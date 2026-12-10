import { NextRequest } from "next/server";
import { getRequestContext } from "@cloudflare/next-on-pages";

export type UserRole = "ADMIN" | "AV_STAFF" | "BOOKING";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  mustChangePassword?: boolean;
}

export const SESSION_COOKIE_NAME = "dct_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

function getAuthSecret(): string {
  try {
    const ctx = getRequestContext();
    const env = ctx.env as { AUTH_SECRET?: string };
    if (env?.AUTH_SECRET && env.AUTH_SECRET.trim().length > 0) {
      return env.AUTH_SECRET.trim();
    }
  } catch {
    // Fallback during build evaluation
  }
  return process.env.AUTH_SECRET || "fallback-dev-secret-change-in-production-00";
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  const buffer = new ArrayBuffer(Math.floor(clean.length / 2));
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> {
  const normalized = str.trim().replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "===".slice((normalized.length + 3) % 4);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeSalt(saltStr: string): Uint8Array<ArrayBuffer> {
  const clean = saltStr.trim();
  if (/^[0-9a-fA-F]+$/.test(clean) && clean.length % 2 === 0) {
    return fromHex(clean);
  }
  return fromBase64Url(clean);
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signSessionToken(user: SessionUser): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS;
  const payloadObj = { ...user, exp };
  const payloadBytes = new TextEncoder().encode(JSON.stringify(payloadObj));
  const payloadB64 = toBase64Url(payloadBytes);

  const key = await importHmacKey(getAuthSecret());
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payloadB64)
  );
  const sigB64 = toBase64Url(new Uint8Array(sigBuffer));
  return `${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(
  token: string | undefined | null
): Promise<SessionUser | null> {
  if (!token || !token.includes(".")) return null;
  const [payloadB64, sigB64] = token.split(".");
  if (!payloadB64 || !sigB64) return null;

  try {
    const key = await importHmacKey(getAuthSecret());
    const sigBytes = fromBase64Url(sigB64);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes,
      new TextEncoder().encode(payloadB64)
    );
    if (!valid) return null;

    const payloadJson = new TextDecoder().decode(fromBase64Url(payloadB64));
    const parsed = JSON.parse(payloadJson) as SessionUser & { exp?: number };

    if (parsed.exp && parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }

    return {
      id: parsed.id,
      email: parsed.email,
      name: parsed.name,
      role: parsed.role,
      mustChangePassword: Boolean(parsed.mustChangePassword),
    };
  } catch {
    return null;
  }
}

export async function getSessionUserFromRequest(
  request: NextRequest | Request
): Promise<SessionUser | null> {
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`) || c.startsWith("ev_booking_session="));
  if (!match) return null;
  const eqIdx = match.indexOf("=");
  const token = decodeURIComponent(match.slice(eqIdx + 1));
  return verifySessionToken(token);
}

export const getCurrentUser = getSessionUserFromRequest;
export const getSessionFromRequest = getSessionUserFromRequest;
export const getCurrentUserFromRequest = getSessionUserFromRequest;

export async function createSessionCookie(user: SessionUser): Promise<{
  name: string;
  value: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: "lax";
  path: string;
  maxAge: number;
}> {
  const token = await signSessionToken(user);
  return {
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

export function clearSessionCookie(): {
  name: string;
  value: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: "lax";
  path: string;
  maxAge: number;
} {
  return {
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  };
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const iterations = 100000;
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  const hashBytes = new Uint8Array(derivedBits);
  return `pbkdf2$${iterations}$${toBase64Url(salt)}$${toBase64Url(hashBytes)}`;
}

async function derivePbkdf2(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  bitLength = 256
): Promise<Uint8Array<ArrayBuffer>> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    bitLength
  );
  return new Uint8Array(derivedBits);
}

export async function verifyPassword(
  password: string,
  storedHash: string,
  legacySalt?: string
): Promise<boolean> {
  try {
    if (!storedHash) return false;
    const cleanStored = storedHash.trim();

    // Format 1: pbkdf2$iterations$salt$hash (or pbkdf2$salt$hash)
    if (cleanStored.startsWith("pbkdf2$")) {
      const parts = cleanStored.split("$");
      if (parts.length !== 3 && parts.length !== 4) return false;
      const iterations = parts.length === 4 ? parseInt(parts[1], 10) : 100000;
      const salt = decodeSalt(parts.length === 4 ? parts[2] : parts[1]);
      const hashPart = (parts.length === 4 ? parts[3] : parts[2]).trim();
      const actualBytes = await derivePbkdf2(password, salt, iterations, 256);

      return (
        toBase64Url(actualBytes) === hashPart.replace(/=+$/, "") ||
        toHex(actualBytes) === hashPart.toLowerCase()
      );
    }

    // Format 2: Separate salt column in D1 (hex or base64/base64url)
    if (legacySalt) {
      const salt = decodeSalt(legacySalt);
      const actualBytes = await derivePbkdf2(password, salt, 100000, 256);
      const normalizedHash = cleanStored.replace(/=+$/, "");
      return (
        toHex(actualBytes) === cleanStored.toLowerCase() ||
        toBase64Url(actualBytes) === normalizedHash
      );
    }

    // Format 3: Plaintext fallback
    return password === cleanStored;
  } catch {
    return false;
  }
}
