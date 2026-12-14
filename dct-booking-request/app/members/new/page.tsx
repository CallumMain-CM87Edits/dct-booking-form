"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MemberRecord } from "@/types/booking";
import { readJsonResponse } from "@/lib/http-json";

export default function NewMemberPage() {
  const router = useRouter();
  const [companyName, setCompanyName] = useState("");
  const [sharepointUrl, setSharepointUrl] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [aiBlurb, setAiBlurb] = useState("");

  const [existingMembers, setExistingMembers] = useState<MemberRecord[]>([]);
  const [conflictMatch, setConflictMatch] = useState<MemberRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/members")
      .then((res) => (res.ok ? readJsonResponse<{ members?: MemberRecord[] }>(res) : null))
      .then((data) => {
        if (Array.isArray(data?.members)) {
          setExistingMembers(data.members);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const clean = companyName.trim().toLowerCase();
    if (!clean) {
      setConflictMatch(null);
      return;
    }
    const found =
      existingMembers.find((m) => m.companyName.trim().toLowerCase() === clean) ||
      null;
    setConflictMatch(found);
  }, [companyName, existingMembers]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: companyName.trim(),
          sharepointUrl: sharepointUrl.trim(),
          logoUrl: logoUrl.trim(),
          websiteUrl: websiteUrl.trim(),
          aiBlurb: aiBlurb.trim(),
        }),
      });
      const data = await readJsonResponse<{
        error?: string;
        member?: MemberRecord;
        conflict?: MemberRecord;
      }>(res);
      setSubmitting(false);

      if (!res.ok) {
        if (data?.conflict) {
          setConflictMatch(data.conflict);
        }
        setError(data?.error || "Failed to create member.");
        return;
      }

      if (data?.member?.slug) {
        router.push(`/members/${encodeURIComponent(data.member.slug)}`);
      } else {
        router.push("/members");
      }
    } catch {
      setSubmitting(false);
      setError("Network error while creating member.");
    }
  };

  return (
    <div style={{ maxWidth: "720px", margin: "24px auto", padding: "0 16px 48px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          marginBottom: "18px",
        }}
      >
        <div>
          <h1 style={{ fontSize: "22px", fontWeight: 700, margin: 0 }}>
            New Member
          </h1>
          <p style={{ fontSize: "13px", color: "var(--color-text-subtle)", margin: "4px 0 0" }}>
            Add a company to the Member Hub with conflict checking, SharePoint link, and logo image link.
          </p>
        </div>

        <a
          href="/members"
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
          &larr; Back to Member Hub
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
            marginBottom: "14px",
          }}
        >
          {error}
        </div>
      )}

      {conflictMatch && (
        <div
          role="alert"
          style={{
            padding: "12px 14px",
            borderRadius: "6px",
            backgroundColor: "var(--status-pending-bg)",
            border: "1px solid var(--status-pending-border)",
            color: "var(--status-pending-text)",
            fontSize: "13px",
            fontWeight: 600,
            marginBottom: "14px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <span>
            Database conflict: <strong>{conflictMatch.companyName}</strong> already exists.
          </span>
          <a
            href={`/members/${encodeURIComponent(conflictMatch.slug)}`}
            style={{
              color: "var(--color-primary)",
              fontWeight: 700,
              textDecoration: "underline",
            }}
          >
            Open Existing Hub &rarr;
          </a>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px",
          padding: "20px",
          boxShadow: "var(--shadow-card)",
          display: "flex",
          flexDirection: "column",
          gap: "14px",
        }}
      >
        <div>
          <label htmlFor="new-member-company" style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "4px" }}>
            Company Name *
          </label>
          <input
            id="new-member-company"
            type="text"
            required
            placeholder="e.g. Example Energy Ltd"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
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
          <label htmlFor="new-member-sharepoint" style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "4px" }}>
            SharePoint Location URL
          </label>
          <input
            id="new-member-sharepoint"
            type="url"
            placeholder="https://dcthomson.sharepoint.com/..."
            value={sharepointUrl}
            onChange={(e) => setSharepointUrl(e.target.value)}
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
          <label htmlFor="new-member-logo" style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "4px" }}>
            Logo Image Link (URL from company website)
          </label>
          <input
            id="new-member-logo"
            type="url"
            placeholder="https://example.com/logo.png"
            value={logoUrl}
            onChange={(e) => setLogoUrl(e.target.value)}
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
          <label htmlFor="new-member-website" style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "4px" }}>
            Company Website URL (Optional)
          </label>
          <input
            id="new-member-website"
            type="url"
            placeholder="https://example.com"
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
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
          <label htmlFor="new-member-blurb" style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "4px" }}>
            Company Summary / Blurb (Optional)
          </label>
          <textarea
            id="new-member-blurb"
            rows={3}
            placeholder="Verified overview of the company..."
            value={aiBlurb}
            onChange={(e) => setAiBlurb(e.target.value)}
            style={{
              width: "100%",
              padding: "8px 10px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-canvas)",
              color: "var(--color-text-main)",
              fontSize: "13px",
            }}
          />
        </div>

        <div>
          <button
            type="submit"
            disabled={submitting || Boolean(conflictMatch)}
            style={{
              padding: "10px 18px",
              borderRadius: "4px",
              border: "none",
              backgroundColor: conflictMatch ? "var(--color-border)" : "var(--color-primary)",
              color: "#ffffff",
              fontSize: "14px",
              fontWeight: 700,
              cursor: submitting || conflictMatch ? "not-allowed" : "pointer",
            }}
          >
            {submitting ? "Saving Member..." : "Create Member"}
          </button>
        </div>
      </form>
    </div>
  );
}
