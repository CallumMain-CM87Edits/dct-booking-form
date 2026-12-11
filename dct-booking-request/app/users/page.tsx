"use client";

import React, { useEffect, useState } from "react";

interface UserRecord {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "AV_STAFF" | "BOOKING";
  must_change_password?: number;
  created_at: string;
}

interface BulkCandidate {
  name: string;
  email: string;
  role: "ADMIN" | "AV_STAFF" | "BOOKING";
}

interface CreatedCredential {
  name: string;
  email: string;
  role: string;
  tempPassword: string;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export default function UsersManagementPage() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Single-user creation state
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"ADMIN" | "AV_STAFF" | "BOOKING">("BOOKING");
  const [tempPassword, setTempPassword] = useState("");
  const [creatingSingle, setCreatingSingle] = useState(false);

  // Bulk user import state
  const [bulkText, setBulkText] = useState("");
  const [sharedTempPassword, setSharedTempPassword] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [createdCredentials, setCreatedCredentials] = useState<CreatedCredential[]>([]);
  const [skippedRows, setSkippedRows] = useState<Array<{ email: string; reason: string }>>([]);

  async function loadUsers() {
    try {
      const res = await fetch("/api/users");
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to load users.");
        setLoading(false);
        return;
      }
      const list = Array.isArray(data) ? data : Array.isArray(data.users) ? data.users : [];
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
      const data = await res.json();
      setCreatingSingle(false);
      if (!res.ok) {
        setError(data.error || "Failed to create user.");
        return;
      }
      setName("");
      setEmail("");
      setTempPassword("");
      setSuccessMsg(`Created user ${data.user?.email || email}.`);
      await loadUsers();
    } catch {
      setCreatingSingle(false);
      setError("Network error while creating user.");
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
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Failed to delete user.");
        return;
      }
      setSuccessMsg(`Removed ${userEmail}.`);
      await loadUsers();
    } catch {
      setError("Network error while deleting user.");
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setBulkText(String(reader.result || ""));
    };
    reader.readAsText(file);
  };

  const parseBulkInput = (text: string): BulkCandidate[] => {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return [];

    const firstCols = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
    const hasHeader = firstCols.includes("email") && firstCols.includes("name");

    const nameIdx = hasHeader ? firstCols.indexOf("name") : 0;
    const emailIdx = hasHeader ? firstCols.indexOf("email") : 1;
    const roleIdx = hasHeader ? firstCols.indexOf("role") : 2;

    const dataLines = hasHeader ? lines.slice(1) : lines;
    const candidates: BulkCandidate[] = [];

    for (const line of dataLines) {
      const cols = parseCsvLine(line);
      const parsedName = (cols[nameIdx] || "").trim();
      const parsedEmail = (cols[emailIdx] || "").trim().toLowerCase();
      const rawRole = (roleIdx >= 0 ? cols[roleIdx] : "BOOKING")
        ?.trim()
        .toUpperCase();
      const parsedRole: "ADMIN" | "AV_STAFF" | "BOOKING" =
        rawRole === "ADMIN" || rawRole === "AV_STAFF" ? rawRole : "BOOKING";

      if (parsedName && parsedEmail) {
        candidates.push({
          name: parsedName,
          email: parsedEmail,
          role: parsedRole,
        });
      }
    }
    return candidates;
  };

  const handleBulkCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setCreatedCredentials([]);
    setSkippedRows([]);

    const candidates = parseBulkInput(bulkText);
    if (candidates.length === 0) {
      setError("Paste CSV rows or upload a CSV file with name, email, and role columns.");
      return;
    }

    setBulkBusy(true);
    try {
      const res = await fetch("/api/users/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          users: candidates,
          sharedTempPassword: sharedTempPassword.trim(),
        }),
      });
      const data = await res.json();
      setBulkBusy(false);

      if (!res.ok) {
        setError(data.error || "Bulk user creation failed.");
        return;
      }

      const createdList: CreatedCredential[] = Array.isArray(data.created)
        ? data.created
        : [];
      const skippedList: Array<{ email: string; reason: string }> = Array.isArray(
        data.skipped
      )
        ? data.skipped
        : [];

      setCreatedCredentials(createdList);
      setSkippedRows(skippedList);
      setSuccessMsg(
        `Bulk import complete: ${createdList.length} user(s) created, ${skippedList.length} skipped.`
      );
      await loadUsers();
    } catch {
      setBulkBusy(false);
      setError("Network error during bulk user creation.");
    }
  };

  const downloadCredentialsCsv = () => {
    if (createdCredentials.length === 0) return;
    const header = "name,email,role,temporary_password";
    const rows = createdCredentials.map(
      (c) =>
        `"${c.name.replace(/"/g, '""')}","${c.email}","${c.role}","${c.tempPassword.replace(/"/g, '""')}"`
    );
    const blob = new Blob([[header, ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "evbooking-new-user-credentials.csv";
    a.click();
    URL.revokeObjectURL(url);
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
            Create individual or bulk booking accounts. New users are prompted to set their own password on first login.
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
          }}
        >
          {successMsg}
        </div>
      )}

      {/* Bulk User Import Card */}
      <form
        onSubmit={handleBulkCreate}
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px",
          padding: "18px",
          marginBottom: "20px",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <h2 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 6px" }}>
          Bulk Create Users (CSV Upload or Paste)
        </h2>
        <p
          style={{
            fontSize: "13px",
            color: "var(--color-text-subtle)",
            margin: "0 0 12px",
          }}
        >
          Upload <code>bulk-users-from-import-v2.csv</code> or paste lines formatted as{" "}
          <code>name, email, role</code>. Leave the shared password blank to generate a unique random password per user.
        </p>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "12px",
            alignItems: "center",
            marginBottom: "12px",
          }}
        >
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={handleCsvFileUpload}
            style={{ fontSize: "13px" }}
          />

          <input
            type="text"
            placeholder="Optional shared temp password (min 8 chars)"
            value={sharedTempPassword}
            onChange={(e) => setSharedTempPassword(e.target.value)}
            style={{
              flex: "1 1 240px",
              padding: "7px 10px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-canvas)",
              color: "var(--color-text-main)",
              fontSize: "13px",
            }}
          />
        </div>

        <textarea
          rows={6}
          value={bulkText}
          onChange={(e) => setBulkText(e.target.value)}
          placeholder={"name,email,role\nJacqui Gray,jagray@dcthomson.co.uk,BOOKING"}
          style={{
            width: "100%",
            padding: "8px 10px",
            borderRadius: "4px",
            border: "1px solid var(--color-border)",
            backgroundColor: "var(--color-bg-canvas)",
            color: "var(--color-text-main)",
            fontFamily: "monospace",
            fontSize: "12px",
            marginBottom: "12px",
          }}
        />

        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
          <button
            type="submit"
            disabled={bulkBusy}
            style={{
              padding: "8px 16px",
              borderRadius: "4px",
              border: "none",
              backgroundColor: "var(--color-primary)",
              color: "#ffffff",
              fontSize: "13px",
              fontWeight: 600,
              cursor: bulkBusy ? "not-allowed" : "pointer",
            }}
          >
            {bulkBusy ? "Creating Accounts..." : "Bulk Create Accounts"}
          </button>

          {createdCredentials.length > 0 && (
            <button
              type="button"
              onClick={downloadCredentialsCsv}
              style={{
                padding: "8px 14px",
                borderRadius: "4px",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg-canvas)",
                color: "var(--color-text-main)",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Download Credentials CSV ({createdCredentials.length})
            </button>
          )}
        </div>

        {createdCredentials.length > 0 && (
          <div style={{ marginTop: "14px", overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "12px",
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
                  <th style={{ padding: "8px" }}>Name</th>
                  <th style={{ padding: "8px" }}>Email</th>
                  <th style={{ padding: "8px" }}>Role</th>
                  <th style={{ padding: "8px" }}>Temporary Password</th>
                </tr>
              </thead>
              <tbody>
                {createdCredentials.map((c) => (
                  <tr
                    key={c.email}
                    style={{ borderBottom: "1px solid var(--color-border)" }}
                  >
                    <td style={{ padding: "8px" }}>{c.name}</td>
                    <td style={{ padding: "8px" }}>{c.email}</td>
                    <td style={{ padding: "8px" }}>{c.role}</td>
                    <td style={{ padding: "8px", fontFamily: "monospace", fontWeight: 700 }}>
                      {c.tempPassword}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {skippedRows.length > 0 && (
          <div
            style={{
              marginTop: "10px",
              fontSize: "12px",
              color: "var(--color-text-subtle)",
            }}
          >
            <strong>Skipped:</strong>{" "}
            {skippedRows.map((s) => `${s.email} (${s.reason})`).join(", ")}
          </div>
        )}
      </form>

      {/* Add Single User Form */}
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

      {/* Existing Users List */}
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
                <th style={{ padding: "10px 12px" }}>Role</th>
                <th style={{ padding: "10px 12px" }}>Password Reset</th>
                <th style={{ padding: "10px 12px", textAlign: "right" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} style={{ borderBottom: "1px solid var(--color-border)" }}>
                  <td style={{ padding: "10px 12px", fontWeight: 600 }}>{u.name}</td>
                  <td style={{ padding: "10px 12px" }}>{u.email}</td>
                  <td style={{ padding: "10px 12px" }}>{u.role}</td>
                  <td style={{ padding: "10px 12px", color: "var(--color-text-subtle)" }}>
                    {u.must_change_password ? "Required on next login" : "Active"}
                  </td>
                  <td style={{ padding: "10px 12px", textAlign: "right" }}>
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
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
