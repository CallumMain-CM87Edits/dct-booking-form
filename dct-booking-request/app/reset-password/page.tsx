"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "@/components/booking-form.module.css";

export default function ResetPasswordPage() {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Password update failed.");
      }

      router.push("/");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error updating password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: "440px", margin: "40px auto" }}>
      <form className={styles.card} onSubmit={handleReset}>
        <div className={styles.cardHeader}>
          <div className={styles.cardTitle}>Password Reset Required</div>
          <div className={styles.cardDescription}>
            Set a permanent password before accessing the booking workspace
          </div>
        </div>

        <div className={styles.cardContent}>
          {error && <div className={styles.errorBanner}>{error}</div>}

          <div className={styles.fieldGroup}>
            <label className={styles.label}>New Password (min 8 characters)</label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className={styles.input}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.label}>Confirm New Password</label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={styles.input}
            />
          </div>

          <button type="submit" className={styles.buttonPrimary} disabled={loading}>
            {loading ? "Saving..." : "Save New Password & Continue"}
          </button>
        </div>
      </form>
    </div>
  );
}
