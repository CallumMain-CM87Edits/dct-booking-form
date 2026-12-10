"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfoMessage(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid credentials.");
        setLoading(false);
        return;
      }

      if (data.mustChangePassword) {
        router.push("/reset-password");
      } else {
        router.push("/");
      }
      router.refresh();
    } catch {
      setError("Network error while signing in.");
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfoMessage(null);

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const data = await res.json();
      setLoading(false);

      if (!res.ok) {
        setError(data.error || "Could not send reset link.");
        return;
      }

      setInfoMessage(
        data.message ||
          "If an account exists for that email address, a password reset link has been sent."
      );
    } catch {
      setError("Network error while requesting password reset.");
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        maxWidth: "420px",
        margin: "48px auto",
        backgroundColor: "var(--color-bg-card)",
        border: "1px solid var(--color-border)",
        borderRadius: "8px",
        padding: "28px",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div style={{ textAlign: "center", marginBottom: "20px" }}>
        <img
          src="/brand-logo.svg"
          alt="Energy Voice / E-FWD"
          className="brand-logo"
          style={{ height: "38px", width: "auto", margin: "0 auto 14px" }}
        />
        <h1 style={{ fontSize: "20px", fontWeight: 700, marginBottom: "6px" }}>
          {mode === "login"
            ? "Sign in to Energy Video Production System"
            : "Reset Your Password"}
        </h1>
        <p style={{ fontSize: "13px", color: "var(--color-text-subtle)" }}>
          {mode === "login"
            ? "Enter your assigned credentials to manage Energy Voice and E-FWD video bookings"
            : "Enter your work email address and we will send you a 30-minute password reset link"}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            backgroundColor: "var(--status-rejected-bg)",
            border: "1px solid var(--status-rejected-border)",
            color: "var(--status-rejected-text)",
            padding: "10px 12px",
            borderRadius: "4px",
            fontSize: "13px",
            fontWeight: 600,
            marginBottom: "14px",
          }}
        >
          {error}
        </div>
      )}

      {infoMessage && (
        <div
          role="status"
          style={{
            backgroundColor: "var(--status-approved-bg)",
            border: "1px solid var(--status-approved-border)",
            color: "var(--status-approved-text)",
            padding: "10px 12px",
            borderRadius: "4px",
            fontSize: "13px",
            fontWeight: 600,
            marginBottom: "14px",
          }}
        >
          {infoMessage}
        </div>
      )}

      {mode === "login" ? (
        <form
          onSubmit={handleLoginSubmit}
          style={{ display: "flex", flexDirection: "column", gap: "14px" }}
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
              placeholder="name@dcthomson.co.uk"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "4px",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg-canvas)",
                color: "var(--color-text-main)",
                fontSize: "14px",
              }}
            />
          </div>

          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "4px",
              }}
            >
              <label
                htmlFor="login-password"
                style={{ fontSize: "13px", fontWeight: 600 }}
              >
                Password
              </label>
              <button
                type="button"
                onClick={() => {
                  setMode("forgot");
                  setError(null);
                  setInfoMessage(null);
                }}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  color: "var(--color-primary)",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                  textDecoration: "underline",
                }}
              >
                Forgot password?
              </button>
            </div>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{
                width: "100%",
                padding: "9px 12px",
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
            disabled={loading}
            style={{
              marginTop: "4px",
              padding: "10px 16px",
              borderRadius: "4px",
              border: "none",
              backgroundColor: "var(--color-primary)",
              color: "#ffffff",
              fontSize: "14px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>
      ) : (
        <form
          onSubmit={handleForgotSubmit}
          style={{ display: "flex", flexDirection: "column", gap: "14px" }}
        >
          <div>
            <label
              htmlFor="reset-email"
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
              id="reset-email"
              type="email"
              required
              autoComplete="email"
              placeholder="name@dcthomson.co.uk"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{
                width: "100%",
                padding: "9px 12px",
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
            disabled={loading}
            style={{
              marginTop: "4px",
              padding: "10px 16px",
              borderRadius: "4px",
              border: "none",
              backgroundColor: "var(--color-primary)",
              color: "#ffffff",
              fontSize: "14px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {loading ? "Sending reset link..." : "Send Password Reset Link"}
          </button>

          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
              setInfoMessage(null);
            }}
            style={{
              background: "none",
              border: "none",
              padding: "4px 0 0",
              color: "var(--color-text-subtle)",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            &larr; Back to Sign In
          </button>
        </form>
      )}
    </div>
  );
}
