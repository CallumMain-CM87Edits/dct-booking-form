import { NextRequest } from "next/server";

export type UserRole = "ADMIN" | "AV_STAFF" | "BOOKING" | "EDITORIAL";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  mustChangePassword?: boolean;
}

export const SESSION_COOKIE_NAME = "dct_session";
export const SHARED_COOKIE_DOMAIN = ".evbooking.link";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

const DEFAULT_DEV_SECRET = "dev-only-insecure-secret-change-in-production";

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.trim().length >= 16) {
    return secret.trim();
  }
  return DEFAULT_DEV_SECRET;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(input: string): Uint8Array {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.trim();
  if (clean.length % 2 !== 0) {
    throw new Error("Invalid hex string length");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function importHmacKey(): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    "raw",
    enc.encode(getAuthSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function signPayload(payloadB64: string): Promise<string> {
  const key = await importHmacKey();
  const enc = new TextEncoder();
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    enc.encode(payloadB64)
  );
  return toBase64Url(new Uint8Array(sigBuffer));
}

async function derivePbkdf2Bits(
  password: string,
  saltBytes: Uint8Array,
  iterations: number
): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const saltBuffer = saltBytes.buffer.slice(
    saltBytes.byteOffset,
    saltBytes.byteOffset + saltBytes.byteLength
  ) as ArrayBuffer;
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBuffer,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return new Uint8Array(bits);
}

export function normalizeRole(role: unknown): UserRole {
  const upper = String(role || "").toUpperCase();
  if (upper === "ADMIN") return "ADMIN";
  if (upper === "AV_STAFF") return "AV_STAFF";
  if (upper === "EDITORIAL") return "EDITORIAL";
  return "BOOKING";
}

export async function hashPassword(
  password: string
): Promise<{ passwordHash: string; salt: string }> {
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = toHex(saltBytes);
  const derived = await derivePbkdf2Bits(password, saltBytes, 100000);
  const hashHex = toHex(derived);
  return {
    passwordHash: `pbkdf2$100000$${saltHex}$${hashHex}`,
    salt: saltHex,
  };
}

export async function verifyPassword(
  password: string,
  storedHash: string,
  storedSalt: string
): Promise<boolean> {
  if (!password || !storedHash) return false;
  const trimmedHash = storedHash.trim();

  // Primary format in D1: pbkdf2$<iterations>$<saltHex>$<hashHex>
  if (trimmedHash.startsWith("pbkdf2$")) {
    const parts = trimmedHash.split("$");
    if (parts.length === 4) {
      const iterations = parseInt(parts[1], 10) || 100000;
      const saltBytes = fromHex(parts[2]);
      const expectedHex = parts[3].toLowerCase();
      const derived = await derivePbkdf2Bits(password, saltBytes, iterations);
      return timingSafeEqual(toHex(derived).toLowerCase(), expectedHex);
    }
  }

  // Fallback for separate salt column or salt:hash strings across hex/base64url/base64
  const saltSource = trimmedHash.includes(":")
    ? trimmedHash.split(":")[0]
    : storedSalt;
  const targetHash = trimmedHash.includes(":")
    ? trimmedHash.split(":")[1]
    : trimmedHash;
  if (!saltSource) return false;

  const cleanSalt = saltSource.trim();
  const saltBytes = /^[0-9a-fA-F]+$/.test(cleanSalt)
    ? fromHex(cleanSalt)
    : fromBase64Url(cleanSalt);

  for (const iterations of [100000, 10000]) {
    const derived = await derivePbkdf2Bits(password, saltBytes, iterations);
    const hex = toHex(derived);
    const b64Url = toBase64Url(derived);
    const b64 = toBase64(derived);
    if (
      timingSafeEqual(hex.toLowerCase(), targetHash.toLowerCase()) ||
      timingSafeEqual(b64Url, targetHash) ||
      timingSafeEqual(b64, targetHash)
    ) {
      return true;
    }
  }

  return false;
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const payload = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: normalizeRole(user.role),
    mustChangePassword: Boolean(user.mustChangePassword),
    iat: nowSeconds,
    exp: nowSeconds + SESSION_MAX_AGE_SECONDS,
  };
  const payloadB64 = toBase64Url(
    new TextEncoder().encode(JSON.stringify(payload))
  );
  const sig = await signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export const signSessionToken = createSessionToken;

export async function verifySessionToken(
  token: string | undefined | null
): Promise<SessionUser | null> {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;

  try {
    const expectedSig = await signPayload(payloadB64);
    if (!timingSafeEqual(providedSig, expectedSig)) {
      return null;
    }

    const decodedJson = new TextDecoder().decode(fromBase64Url(payloadB64));
    const parsed = JSON.parse(decodedJson) as {
      id?: unknown;
      email?: unknown;
      name?: unknown;
      role?: unknown;
      mustChangePassword?: unknown;
      exp?: unknown;
    };

    if (
      typeof parsed.id !== "string" ||
      typeof parsed.email !== "string" ||
      typeof parsed.name !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (parsed.exp <= nowSeconds) {
      return null;
    }

    return {
      id: parsed.id,
      email: parsed.email,
      name: parsed.name,
      role: normalizeRole(parsed.role),
      mustChangePassword: Boolean(parsed.mustChangePassword),
    };
  } catch {
    return null;
  }
}

export async function getSessionUserFromRequest(
  request: NextRequest
): Promise<SessionUser | null> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function getSharedSessionCookieOptions(maxAgeSeconds?: number) {
  const resolvedMaxAge =
    typeof maxAgeSeconds === "number" ? maxAgeSeconds : SESSION_MAX_AGE_SECONDS;
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: true,
    path: "/",
    domain: SHARED_COOKIE_DOMAIN,
    maxAge: resolvedMaxAge,
  };
}
