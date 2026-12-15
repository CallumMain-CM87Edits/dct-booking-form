"use client";

import React, { useEffect, useState } from "react";
import { readJsonResponse } from "@/lib/http-json";

interface UserRecord {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "AV_STAFF" | "BOOKING";
  must_change_password?: number;
  created_at: string;
}

const SHOW_BULK_IMPORT = false;

export default function UsersManagementPage() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);
  const [updatingRoleUserId, setUpdatingRoleUserId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"ADMIN" | "AV_STAFF" | "BOOKING">("BOOKING");
  const [tempPassword, setTempPassword] = useState("");
  const [creatingSingle, setCreatingSingle] = useState(false);

  async function loadUsers() {
    try {
      const res = await fetch("/api/users");
      const data = await readJsonResponse<
        UserRecord[] | { error?: string; users?: UserRecord[]; currentUser?: { id?: string } }
      >(res);
      if (!res.ok) {
        setError((!Array.isArray(data) && data?.error) || "Unable to load users.");
        setLoading(false);
        return;
      }
      if (!Array.isArray(data) && data?.currentUser?.id) {
        setCurrentUserId(data.currentUser.id);
      }
      const list: UserRecord[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.users)
        ? data.users
        : [];
      setUsers(list);
      setLoading(false);
    } catch {
      setError("Network error while loading users.");
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  const handleSingleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingSingle(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          role,
          password: tempPassword,
        }),
      });
      const data = await readJsonResponse<{ error?: string; user?: { email?: string } }>(res);
      setCreatingSingle(false);
      if (!res.ok) {
        setError(data?.error || "Failed to create user.");
        return;
      }
      setName("");
      setEmail("");
      setTempPassword("");
      setSuccessMsg(`Created user ${data?.user?.email || email}.`);
      await loadUsers();
    } catch {
      setCreatingSingle(false);
      setError("Network error while creating user.");
    }
  };

  const handleRoleChange = async (
    target: UserRecord,
    nextRole: "ADMIN" | "AV_STAFF" | "BOOKING"
  ) => {
    if (target.role === nextRole) return;
    setUpdatingRoleUserId(target.id);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: target.id,
          role: nextRole,
        }),
      });
      const data = await readJsonResponse<{
        error?: string;
        users?: UserRecord[];
      }>(res);
      setUpdatingRoleUserId(null);

      if (!res.ok) {
        setError(data?.error || "Failed to update user group.");
        return;
      }

      if (Array.isArray(data?.users)) {
        setUsers(data.users);
      } else {
        setUsers((prev) =>
          prev.map((u) => (u.id === target.id ? { ...u, role: nextRole } : u))
        );
      }
      setSuccessMsg(`Updated ${target.name} (${target.email}) to ${nextRole}.`);
    } catch {
      setUpdatingRoleUserId(null);
      setError("Network error while updating user group.");
    }
  };

  const handleForcePasswordReset = async (target: UserRecord) => {
    if (
      !window.confirm(
        `Force a password reset for ${target.name} (${target.email}) and send them a notification email?`
      )
    ) {
      return;
    }

    setResettingUserId(target.id);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/users/force-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: target.id }),
      });
      const data = await readJsonResponse<{
        error?: string;
        emailSent?: boolean;
        tempPassword?: string;
        emailWarning?: string | null;
      }>(res);
      setResettingUserId(null);

      if (!res.ok) {
        setError(data?.error || "Failed to force password reset.");
        return;
      }

      if (data?.emailSent) {
        setSuccessMsg(
          `Password reset for ${target.email} and notification email sent. Temporary password: ${data.tempPassword || ""}`
        );
      } else {
        setSuccessMsg(
          `Password reset in database for ${target.email} (Temporary password: ${data?.tempPassword || ""}), but email could not be sent${
            data?.emailWarning ? `: ${data.emailWarning}` : "."
          }`
        );
      }

      await loadUsers();
    } catch {
      setResettingUserId(null);
      setError("Network error while forcing password reset.");
    }
  };

  const handleDeleteUser = async (userId: string, userEmail: string) => {
    if (!window.confirm(`Remove user ${userEmail}?`)) return;
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/users?id=${encodeURIComponent(userId)}`, {
        method: "DELETE",
      });
      const data = await readJsonResponse<{ error?: string }>(res);
      if (!res.ok) {
        setError(data?.error || "Failed to delete user.");
        return;
      }
      setSuccessMsg(`Removed ${userEmail}.`);
      await loadUsers();
    } catch {
      setError("Network error while deleting user.");
    }
  };

  return (
    <div style={{ maxWidth: "1040px", margin: "24px auto", padding: "0 16px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
          marginBottom: "18px",
        }}
      >
        <div>
          <h1 style={{ fontSize: "21px", fontWeight: 700, margin: 0 }}>
            User &amp; Role Management
          </h1>
          <p
            style={{
              fontSize: "13px",
              color: "var(--color-text-subtle)",
              margin: "4px 0 0",
            }}
          >
            Manage system accounts, role groups, and forced password resets.
          </p>
        </div>

        <a
          href="/"
          style={{
            padding: "8px 14px",
            borderRadius: "4px",
            border: "1px solid var(--color-border)",
            backgroundColor: "var(--color-bg-card)",
            color: "var(--color-text-main)",
            fontSize: "13px",
            fontWeight: 600,
            textDecoration: "none",
          }}
        >
          &larr; Dashboard
        </a>
      </div>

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
            marginBottom: "16px",
          }}
        >
          {error}
        </div>
      )}

      {successMsg && (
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
            wordBreak: "break-word",
          }}
        >
          {successMsg}
        </div>
      )}

      {SHOW_BULK_IMPORT && null}

      <form
        onSubmit={handleSingleCreate}
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px",
          padding: "18px",
          marginBottom: "20px",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <h2 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 12px" }}>
          Add Single User
        </h2>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: "10px",
          }}
        >
          <input
            type="text"
            required
            placeholder="Full Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            style={{
              padding: "8px 10px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-canvas)",
              color: "var(--color-text-main)",
              fontSize: "13px",
            }}
          />
          <input
            type="email"
            required
            placeholder="Email Address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={{
              padding: "8px 10px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-canvas)",
              color: "var(--color-text-main)",
              fontSize: "13px",
            }}
          />
          <select
            value={role}
            onChange={(e) =>
              setRole(e.target.value as "ADMIN" | "AV_STAFF" | "BOOKING")
            }
            style={{
              padding: "8px 10px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-canvas)",
              color: "var(--color-text-main)",
              fontSize: "13px",
            }}
          >
            <option value="EDITORIAL">EDITORIAL</option>
            <option value="BOOKING">BOOKING (Requester)</option>
            <option value="AV_STAFF">AV_STAFF (Production)</option>
            <option value="ADMIN">ADMIN</option>
          </select>
          <input
            type="text"
            required
            placeholder="Temporary Password"
            value={tempPassword}
            onChange={(e) => setTempPassword(e.target.value)}
            style={{
              padding: "8px 10px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-canvas)",
              color: "var(--color-text-main)",
              fontSize: "13px",
            }}
          />
        </div>
        <button
          type="submit"
          disabled={creatingSingle}
          style={{
            marginTop: "12px",
            padding: "8px 16px",
            borderRadius: "4px",
            border: "none",
            backgroundColor: "var(--color-primary)",
            color: "#ffffff",
            fontSize: "13px",
            fontWeight: 600,
            cursor: creatingSingle ? "not-allowed" : "pointer",
          }}
        >
          {creatingSingle ? "Creating..." : "Create User"}
        </button>
      </form>

      <div
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px",
          overflowX: "auto",
          boxShadow: "var(--shadow-card)",
        }}
      >
        {loading ? (
          <div style={{ padding: "20px", fontSize: "14px" }}>Loading users...</div>
        ) : (
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "13px",
              textAlign: "left",
            }}
          >
            <thead>
              <tr
                style={{
                  backgroundColor: "var(--color-bg-canvas)",
                  borderBottom: "1px solid var(--color-border)",
                }}
              >
                <th style={{ padding: "10px 12px" }}>Name</th>
                <th style={{ padding: "10px 12px" }}>Email</th>
                <th style={{ padding: "10px 12px" }}>Role Group</th>
                <th style={{ padding: "10px 12px" }}>Password Status</th>
                <th style={{ padding: "10px 12px", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const isResetting = resettingUserId === u.id;
                const isUpdatingRole = updatingRoleUserId === u.id;
                const isSelf = currentUserId !== null && u.id === currentUserId;

                return (
                  <tr
                    key={u.id}
                    style={{ borderBottom: "1px solid var(--color-border)" }}
                  >
                    <td style={{ padding: "10px 12px", fontWeight: 600 }}>
                      {u.name}
                    </td>
                    <td style={{ padding: "10px 12px" }}>{u.email}</td>
                    <td style={{ padding: "10px 12px" }}>
                      {isSelf ? (
                        <span style={{ fontWeight: 600 }}>{u.role} (You)</span>
                      ) : (
                        <select
                          aria-label={`Change role group for ${u.name}`}
                          disabled={isUpdatingRole}
                          value={u.role}
                          onChange={(e) =>
                            void handleRoleChange(
                              u,
                              e.target.value as "ADMIN" | "AV_STAFF" | "BOOKING"
                            )
                          }
                          style={{
                            padding: "5px 8px",
                            borderRadius: "4px",
                            border: "1px solid var(--color-border)",
                            backgroundColor: "var(--color-bg-canvas)",
                            color: "var(--color-text-main)",
                            fontSize: "12px",
                            fontWeight: 600,
                            cursor: isUpdatingRole ? "not-allowed" : "pointer",
                          }}
                        >
                          <option value="BOOKING">BOOKING</option>
                          <option value="AV_STAFF">AV_STAFF</option>
                          <option value="ADMIN">ADMIN</option>
                        </select>
                      )}
                    </td>
                    <td
                      style={{
                        padding: "10px 12px",
                        color: "var(--color-text-subtle)",
                      }}
                    >
                      {u.must_change_password ? "Reset required on next login" : "Active"}
                    </td>
                    <td
                      style={{
                        padding: "10px 12px",
                        textAlign: "right",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "8px",
                        }}
                      >
                        <button
                          type="button"
                          disabled={isResetting}
                          onClick={() => handleForcePasswordReset(u)}
                          style={{
                            padding: "4px 10px",
                            borderRadius: "4px",
                            border: "1px solid var(--color-border)",
                            backgroundColor: "var(--color-bg-canvas)",
                            color: "var(--color-primary)",
                            fontSize: "12px",
                            fontWeight: 600,
                            cursor: isResetting ? "not-allowed" : "pointer",
                          }}
                        >
                          {isResetting ? "Resetting..." : "Force Password Reset"}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u.id, u.email)}
                          style={{
                            padding: "4px 10px",
                            borderRadius: "4px",
                            border: "1px solid var(--status-rejected-border)",
                            backgroundColor: "var(--status-rejected-bg)",
                            color: "var(--status-rejected-text)",
                            fontSize: "12px",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
