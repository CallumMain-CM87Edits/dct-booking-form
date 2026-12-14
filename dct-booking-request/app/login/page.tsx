"use client";

import React, { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { readJsonResponse } from "@/lib/http-json";

function LoginForm() {
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next") || "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setError(null);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 15000);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        signal: controller.signal,
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      const contentType = res.headers.get("content-type") || "";
      const data = contentType.includes("application/json")
        ? await readJsonResponse<{ error?: string; mustChangePassword?: boolean; user?: { must_change_password?: number } }>(res)
        : null;

      if (!res.ok) {
        setError(
          data?.error || `Sign-in failed (HTTP ${res.status}). Please try again.`
        );
        setSubmitting(false);
        return;
      }

      if (data?.mustChangePassword || data?.user?.must_change_password) {
        window.location.assign("/reset-password?forced=1");
        return;
      }

      const safeNext =
        nextParam.startsWith("/") && !nextParam.startsWith("//")
          ? nextParam
          : "/";
      window.location.assign(safeNext);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setError("Sign-in request timed out. Check Cloudflare Worker logs and retry.");
      } else {
        setError("Network error while signing in. Please try again.");
      }
      setSubmitting(false);
    } finally {
      window.clearTimeout(timeoutId);
    }
  };

  return (
    <div
      style={{
        maxWidth: "420px",
        margin: "56px auto",
        padding: "24px",
        backgroundColor: "var(--color-bg-card)",
        border: "1px solid var(--color-border)",
        borderRadius: "8px",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <h1 style={{ fontSize: "20px", fontWeight: 700, margin: "0 0 6px" }}>
        Energy Video Production System
      </h1>
      <p
        style={{
          fontSize: "13px",
          color: "var(--color-text-subtle)",
          margin: "0 0 18px",
        }}
      >
        Sign in with your Energy Video Production System account.
      </p>

      {error && (
        <div
          role="alert"
          style={{
            padding: "12px",
            borderRadius: "6px",
            backgroundColor: "var(--status-rejected-bg)",
            border: "1px solid var(--status-rejected-border)",
            color: "var(--status-rejected-text)",
            fontSize: "13px",
            fontWeight: 600,
            marginBottom: "14px",
          }}
        >
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        style={{ display: "flex", flexDirection: "column", gap: "12px" }}
      >
        <div>
          <label
            htmlFor="login-email"
            style={{
              display: "block",
              fontSize: "13px",
              fontWeight: 600,
              marginBottom: "4px",
            }}
          >
            Email Address
          </label>
          <input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={{
              width: "100%",
              padding: "8px 10px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-canvas)",
              color: "var(--color-text-main)",
              fontSize: "14px",
            }}
          />
        </div>

        <div>
          <label
            htmlFor="login-password"
            style={{
              display: "block",
              fontSize: "13px",
              fontWeight: 600,
              marginBottom: "4px",
            }}
          >
            Password
          </label>
          <input
            id="login-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{
              width: "100%",
              padding: "8px 10px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-canvas)",
              color: "var(--color-text-main)",
              fontSize: "14px",
            }}
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          style={{
            marginTop: "4px",
            padding: "10px 16px",
            borderRadius: "4px",
            border: "none",
            backgroundColor: "var(--color-primary)",
            color: "#ffffff",
            fontSize: "14px",
            fontWeight: 600,
            cursor: submitting ? "not-allowed" : "pointer",
          }}
        >
          {submitting ? "Signing in..." : "Sign In"}
        </button>

        <div style={{ marginTop: "6px", textAlign: "right" }}>
          <a
            href="/forgot-password"
            style={{
              fontSize: "12px",
              color: "var(--color-primary)",
              textDecoration: "underline",
            }}
          >
            Forgot password?
          </a>
        </div>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div
          style={{
            maxWidth: "420px",
            margin: "56px auto",
            padding: "24px",
            fontSize: "14px",
          }}
        >
          Loading sign-in form...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
