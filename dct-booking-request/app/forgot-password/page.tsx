"use client";

import React, { useState } from "react";
import { readJsonResponse } from "@/lib/http-json";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });

      const data = await readJsonResponse<{ error?: string }>(res);
      setSubmitting(false);

      if (!res.ok) {
        setError(data?.error || "Unable to process password reset request.");
        return;
      }

      setSubmitted(true);
    } catch {
      setSubmitting(false);
      setError("Network error while requesting password reset.");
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
        Reset Your Password
      </h1>
      <p
        style={{
          fontSize: "13px",
          color: "var(--color-text-subtle)",
          margin: "0 0 18px",
        }}
      >
        Enter your account email address and we will send you a link to set a new password.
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

      {submitted ? (
        <div>
          <div
            role="status"
            style={{
              padding: "12px",
              borderRadius: "6px",
              backgroundColor: "var(--status-approved-bg)",
              border: "1px solid var(--status-approved-border)",
              color: "var(--status-approved-text)",
              fontSize: "13px",
              fontWeight: 600,
              marginBottom: "16px",
            }}
          >
            If an account exists for <strong>{email}</strong>, a password reset link has been sent. Please check your inbox.
          </div>
          <a
            href="/login"
            style={{
              display: "inline-block",
              padding: "9px 16px",
              borderRadius: "4px",
              backgroundColor: "var(--color-primary)",
              color: "#ffffff",
              fontSize: "13px",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            &larr; Back to Sign In
          </a>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: "12px" }}
        >
          <div>
            <label
              htmlFor="forgot-email"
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
              id="forgot-email"
              type="email"
              required
              autoComplete="email"
              placeholder="name@company.com"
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
            {submitting ? "Sending Reset Link..." : "Send Reset Link"}
          </button>

          <div style={{ marginTop: "6px", textAlign: "right" }}>
            <a
              href="/login"
              style={{
                fontSize: "12px",
                color: "var(--color-primary)",
                textDecoration: "underline",
              }}
            >
              &larr; Back to Sign In
            </a>
          </div>
        </form>
      )}
    </div>
  );
}
