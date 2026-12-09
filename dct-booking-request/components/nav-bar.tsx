"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { SessionUser } from "@/lib/auth";

export function NavBar() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (pathname === "/login") {
      setUser(null);
      return;
    }
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user) setUser(data.user);
      })
      .catch(() => {});
  }, [pathname]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.push("/login");
    router.refresh();
  };

  return (
    <header
      style={{
        backgroundColor: "var(--color-bg-card)",
        borderBottom: "1px solid var(--color-border)",
        minHeight: "52px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: "12px",
        padding: "8px 24px",
        position: "sticky",
        top: 0,
        zIndex: 100,
      }}
    >
      <Link
        href="/"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          textDecoration: "none",
          color: "var(--color-text-main)",
        }}
      >
        <img
          src="/brand-logo.png"
          alt="Energy Video Production System"
          className="brand-logo"
        />
        <span style={{ fontSize: "14px", fontWeight: 600 }}>
          Energy Video Production System
        </span>
      </Link>

      {user && (
        <nav
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
            fontSize: "13px",
            fontWeight: 600,
            flexWrap: "wrap",
          }}
        >
          <Link
            href="/"
            style={{
              color: pathname === "/" ? "var(--color-primary)" : "var(--color-text-main)",
              textDecoration: "none",
            }}
          >
            Dashboard
          </Link>
          <Link
            href="/new"
            style={{
              color: pathname === "/new" ? "var(--color-primary)" : "var(--color-text-main)",
              textDecoration: "none",
            }}
          >
            New Request
          </Link>
          <Link
            href="/calendar"
            style={{
              color: pathname === "/calendar" ? "var(--color-primary)" : "var(--color-text-main)",
              textDecoration: "none",
            }}
          >
            Calendar
          </Link>
          <Link
            href="/admin"
            style={{
              color: pathname === "/admin" ? "var(--color-primary)" : "var(--color-text-main)",
              textDecoration: "none",
            }}
          >
            Booking Queue
          </Link>
          {user.role === "ADMIN" && (
            <Link
              href="/users"
              style={{
                color: pathname === "/users" ? "var(--color-primary)" : "var(--color-text-main)",
                textDecoration: "none",
              }}
            >
              Manage Users
            </Link>
          )}
          <a
            href="https://gdportal.gdg.travel/auth/sso/saml/dcthomson"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              padding: "4px 10px",
              borderRadius: "4px",
              backgroundColor: "var(--color-primary)",
              color: "#ffffff",
              textDecoration: "none",
              fontSize: "12px",
              fontWeight: 600,
            }}
          >
            Travel Booking &nearr;
          </a>
          <span
            style={{
              fontSize: "11px",
              padding: "2px 8px",
              borderRadius: "3px",
              backgroundColor: "var(--color-primary-light)",
              color: "var(--color-primary)",
            }}
          >
            {user.name} ({user.role.replace("_", " ")})
          </span>
          <button
            type="button"
            onClick={handleLogout}
            style={{
              background: "transparent",
              border: "1px solid var(--color-border)",
              borderRadius: "4px",
              padding: "4px 10px",
              fontSize: "12px",
              cursor: "pointer",
              color: "var(--color-text-subtle)",
            }}
          >
            Sign Out
          </button>
        </nav>
      )}
    </header>
  );
}
