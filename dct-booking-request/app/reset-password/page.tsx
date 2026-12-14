"use client";

import React, { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { readJsonResponse } from "@/lib/http-json";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = (searchParams.get("token") || "").trim();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!token) {
      setError("Missing or invalid password reset token. Please request a new reset link.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword, password: newPassword }),
      });
      const data = await readJsonResponse<{ error?: string }>(res);
      setSubmitting(false);

      if (!res.ok) {
        setError(data?.error || "Unable to reset password. The link may have expired.");
        return;
      }

      setDone(true);
    } catch {
      setSubmitting(false);
      setError("Network error while resetting password.");
    }
  };

  return (
    <div
      style={{
        maxWidth: "420px",
        margin: "48px auto",
        padding: "24px",
        backgroundColor: "var(--color-bg-card)",
        border: "1px solid var(--color-border)",
        borderRadius: "8px",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <h1 style={{ fontSize: "20px", fontWeight: 700, margin: "0 0 8px" }}>
        Set New Password
      </h1>
      <p
        style={{
          fontSize: "13px",
          color: "var(--color-text-subtle)",
          margin: "0 0 18px",
        }}
      >
        Choose a new password for your Energy Video Production System account.
      </p>

      {!token && !done && (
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
          No reset token was found in this URL. Please open the full link from your email or request a new reset.
        </div>
      )}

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

      {done ? (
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
            Your password has been updated. You can now sign in.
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
            Go to Sign In &rarr;
          </a>
        </div>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div>
            <label
              htmlFor="new-password"
              style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "4px" }}
            >
              New Password (min 8 characters)
            </label>
            <input
              id="new-password"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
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
              htmlFor="confirm-password"
              style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "4px" }}
            >
              Confirm New Password
            </label>
            <input
              id="confirm-password"
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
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
            disabled={submitting || !token}
            style={{
              marginTop: "4px",
              padding: "10px 16px",
              borderRadius: "4px",
              border: "none",
              backgroundColor: "var(--color-primary)",
              color: "#ffffff",
              fontSize: "14px",
              fontWeight: 600,
              cursor: submitting || !token ? "not-allowed" : "pointer",
            }}
          >
            {submitting ? "Updating Password..." : "Save New Password"}
          </button>
        </form>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div style={{ maxWidth: "420px", margin: "48px auto", padding: "24px", fontSize: "14px" }}>
          Loading reset form...
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
