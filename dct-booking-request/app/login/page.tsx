"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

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
          Sign in to Energy Video Production System
        </h1>
        <p style={{ fontSize: "13px", color: "var(--color-text-subtle)" }}>
          Enter your assigned credentials to manage Energy Voice and E-FWD video bookings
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

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div>
          <label
            htmlFor="login-email"
            style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "4px" }}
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
          <label
            htmlFor="login-password"
            style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "4px" }}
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
    </div>
  );
}
