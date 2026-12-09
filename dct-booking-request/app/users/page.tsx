"use client";

import React, { useEffect, useState } from "react";
import styles from "@/components/booking-form.module.css";

interface UserRow {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "AV_STAFF" | "BOOKING";
  must_reset_password: number;
  created_at: string;
}

export default function UsersManagementPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"ADMIN" | "AV_STAFF" | "BOOKING">("BOOKING");
  const [tempPassword, setTempPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = async () => {
    setLoading(true);
    const res = await fetch("/api/users");
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        email,
        role,
        temporaryPassword: tempPassword,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to create user.");
      return;
    }

    setMessage(`Created ${email} (${role}). They will be forced to reset password on login.`);
    setName("");
    setEmail("");
    setTempPassword("");
    loadUsers();
  };

  const handleForceReset = async (userId: string, userEmail: string) => {
    const newTemp = window.prompt(`Enter a new temporary password for ${userEmail}:`);
    if (!newTemp) return;

    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId,
        action: "FORCE_RESET",
        temporaryPassword: newTemp,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      alert(data.error || "Failed to reset password.");
      return;
    }
    setMessage(`Forced password reset queued for ${userEmail}.`);
    loadUsers();
  };

  const handleDeleteUser = async (userId: string, userEmail: string) => {
    if (!window.confirm(`Permanently delete user ${userEmail}?`)) return;

    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, action: "DELETE" }),
    });

    const data = await res.json();
    if (!res.ok) {
      alert(data.error || "Failed to delete user.");
      return;
    }
    setMessage(`Deleted user ${userEmail}.`);
    loadUsers();
  };

  return (
    <div className={styles.formWrapper}>
      <div className={styles.header}>
        <h1 className={styles.title}>User & Tier Access Control</h1>
        <p className={styles.subtitle}>
          Tier 1 Admin panel: create accounts, assign permission tiers, force password resets, or remove users.
        </p>
      </div>

      {error && <div className={styles.errorBanner}>{error}</div>}
      {message && (
        <div
          style={{
            padding: "12px 16px",
            backgroundColor: "var(--color-primary-light)",
            color: "var(--color-primary)",
            border: "1px solid var(--color-primary)",
            borderRadius: "4px",
            fontSize: "13px",
            fontWeight: 600,
          }}
        >
          {message}
        </div>
      )}

      {/* Create User Form */}
      <form className={styles.card} onSubmit={handleCreateUser}>
        <div className={styles.cardHeader}>
          <div className={styles.cardTitle}>Create New User</div>
          <div className={styles.cardDescription}>
            New accounts are automatically required to set a new password upon first sign-in
          </div>
        </div>
        <div className={styles.cardContent}>
          <div className={styles.grid2}>
            <div className={styles.fieldGroup}>
              <label className={styles.label}>Full Name</label>
              <input
                type="text"
                required
                placeholder="Jane Smith"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={styles.input}
              />
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.label}>Email Address</label>
              <input
                type="email"
                required
                placeholder="j.smith@dcthomson.co.uk"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={styles.input}
              />
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.label}>Permission Tier</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as "ADMIN" | "AV_STAFF" | "BOOKING")}
                className={styles.select}
              >
                <option value="BOOKING">Tier 3 — Booking (Submit & Amend Own)</option>
                <option value="AV_STAFF">Tier 2 — AV Staff (Approve / Reject / Amend)</option>
                <option value="ADMIN">Tier 1 — Admin (Full Access + User Control)</option>
              </select>
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.label}>Temporary Password</label>
              <input
                type="text"
                required
                placeholder="Min 6 characters"
                value={tempPassword}
                onChange={(e) => setTempPassword(e.target.value)}
                className={styles.input}
              />
            </div>
          </div>

          <div className={styles.actions}>
            <button type="submit" className={styles.buttonPrimary}>
              Create User Account
            </button>
          </div>
        </div>
      </form>

      {/* Existing Users List */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardTitle}>Registered Users ({users.length})</div>
        </div>
        <div className={styles.cardContent}>
          {loading ? (
            <p style={{ fontSize: "13px", color: "var(--color-text-subtle)" }}>Loading users...</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {users.map((u) => (
                <div
                  key={u.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "12px",
                    padding: "12px",
                    border: "1px solid var(--color-border)",
                    borderRadius: "4px",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: "14px" }}>
                      {u.name}{" "}
                      <span
                        style={{
                          fontSize: "11px",
                          padding: "2px 6px",
                          borderRadius: "3px",
                          backgroundColor: "var(--color-primary-light)",
                          color: "var(--color-primary)",
                          marginLeft: "6px",
                        }}
                      >
                        {u.role}
                      </span>
                      {Boolean(u.must_reset_password) && (
                        <span
                          style={{
                            fontSize: "11px",
                            padding: "2px 6px",
                            borderRadius: "3px",
                            backgroundColor: "#fff4ce",
                            color: "#7a5c00",
                            marginLeft: "6px",
                          }}
                        >
                          Reset Pending
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: "12px", color: "var(--color-text-subtle)" }}>
                      {u.email}
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      type="button"
                      className={styles.buttonSecondary}
                      onClick={() => handleForceReset(u.id, u.email)}
                    >
                      Force Password Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteUser(u.id, u.email)}
                      style={{
                        backgroundColor: "#a80000",
                        color: "#fff",
                        border: "none",
                        borderRadius: "4px",
                        padding: "6px 12px",
                        fontSize: "13px",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
