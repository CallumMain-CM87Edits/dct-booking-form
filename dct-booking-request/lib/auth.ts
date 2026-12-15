import { NextRequest } from "next/server";
import { getRequestContext } from "@cloudflare/next-on-pages";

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
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export function getSharedSessionCookieOptions(
  maxAgeSeconds = SESSION_MAX_AGE_SECONDS
) {
  return {
    httpOnly: true,
    secure: true,
    sameSite: "lax" as const,
    path: "/",
    domain: SHARED_COOKIE_DOMAIN,
    maxAge: maxAgeSeconds,
  };
}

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
  const payload = JSON.stringify({ ...user, exp });
  const payloadB64 = toBase64Url(new TextEncoder().encode(payload));
  const key = await importHmacKey(getAuthSecret());
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payloadB64)
  );
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

export const createSessionToken = signSessionToken;

export async function verifySessionToken(
  token: string | undefined | null
): Promise<SessionUser | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, sigB64] = parts;
  try {
    const key = await importHmacKey(getAuthSecret());
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64Url(sigB64),
      new TextEncoder().encode(payloadB64)
    );
    if (!valid) return null;

    const jsonText = new TextDecoder().decode(fromBase64Url(payloadB64));
    const parsed = JSON.parse(jsonText) as SessionUser & { exp?: number };
    if (!parsed.id || !parsed.email || !parsed.role) return null;
    if (parsed.exp && Date.now() / 1000 > parsed.exp) return null;

    return {
      id: parsed.id,
      email: parsed.email,
      name: parsed.name || parsed.email,
      role: parsed.role,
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

export async function hashPassword(
  password: string,
  providedSalt?: string,
  iterations = 100_000
): Promise<{ passwordHash: string; salt: string }> {
  const saltBytes = providedSalt
    ? decodeSalt(providedSalt)
    : crypto.getRandomValues(new Uint8Array(16));
  const saltHex = toHex(saltBytes);

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return {
    passwordHash: toHex(new Uint8Array(derived)),
    salt: saltHex,
  };
}

function toStandardBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function verifyPassword(
  password: string,
  storedHash: string,
  storedSalt?: string | null
): Promise<boolean> {
  if (!storedHash) return false;
  if (storedHash.includes(":")) {
    const [saltPart, hashPart] = storedHash.split(":");
    const recomputed = await hashPassword(password, saltPart, 100_000);
    return recomputed.passwordHash === hashPart;
  }
  if (storedSalt) {
    for (const iter of [100_000, 10_000]) {
      const recomputed = await hashPassword(password, storedSalt, iter);
      const derivedBytes = fromHex(recomputed.passwordHash);
      const derivedB64Url = toBase64Url(derivedBytes);
      const derivedStdB64 = toStandardBase64(derivedBytes);
      if (
        recomputed.passwordHash === storedHash ||
        derivedB64Url === storedHash ||
        derivedStdB64 === storedHash
      ) {
        return true;
      }
    }
  }
  return false;
}
