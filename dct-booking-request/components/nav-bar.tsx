"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { SessionUser } from "@/lib/auth";
import { readJsonResponse } from "@/lib/http-json";

export function NavBar() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const current = document.documentElement.getAttribute("data-theme");
    if (current === "dark" || current === "light") {
      setTheme(current);
    } else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
      setTheme("dark");
    }
  }, []);

  useEffect(() => {
    if (pathname === "/login") {
      setUser(null);
      return;
    }
    fetch("/api/auth/me")
      .then((res) =>
        res.ok
          ? readJsonResponse<{ user?: SessionUser }>(res)
          : Promise.resolve(null)
      )
      .then((data) => {
        if (data?.user) setUser(data.user);
      })
      .catch(() => {});
  }, [pathname]);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("ev-theme", next);
    } catch {}
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.push("/login");
    router.refresh();
  };

  const isStaffOrAdmin =
    user?.role === "ADMIN" || user?.role === "AV_STAFF";
  const canSeeEditorialHub =
    user?.role === "EDITORIAL" ||
    user?.role === "ADMIN" ||
    user?.role === "AV_STAFF";

  return (
    <header
      style={{
        backgroundColor: "var(--color-bg-card)",
        borderBottom: "1px solid var(--color-border)",
        position: "sticky",
        top: 0,
        zIndex: 100,
      }}
    >
      <div
        style={{
          maxWidth: "1260px",
          margin: "0 auto",
          minHeight: "52px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "16px",
          padding: "8px 28px",
        }}
      >
        <Link
          href="/"
          aria-label="Energy Video Production System — Home Dashboard"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            textDecoration: "none",
            color: "var(--color-text-main)",
          }}
        >
          <img
            src="/brand-logo.svg"
            alt=""
            aria-hidden="true"
            className="brand-logo"
          />
          <span style={{ fontSize: "14px", fontWeight: 600, whiteSpace: "nowrap" }}>
            Energy Video Production System
          </span>
        </Link>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
            flexShrink: 0,
          }}
        >
          {user && (
            <nav
              aria-label="Primary navigation"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "14px",
                fontSize: "13px",
                fontWeight: 600,
                flexWrap: "nowrap",
              }}
            >
              <Link
                href="/"
                aria-current={pathname === "/" ? "page" : undefined}
                style={{
                  color:
                    pathname === "/"
                      ? "var(--color-primary)"
                      : "var(--color-text-main)",
                  textDecoration: pathname === "/" ? "underline" : "none",
                  whiteSpace: "nowrap",
                }}
              >
                Dashboard
              </Link>
              <Link
                href="/new"
                aria-current={pathname === "/new" ? "page" : undefined}
                style={{
                  color:
                    pathname === "/new"
                      ? "var(--color-primary)"
                      : "var(--color-text-main)",
                  textDecoration: pathname === "/new" ? "underline" : "none",
                  whiteSpace: "nowrap",
                }}
              >
                New Request
              </Link>
              <Link
                href="/calendar"
                aria-current={pathname === "/calendar" ? "page" : undefined}
                style={{
                  color:
                    pathname === "/calendar"
                      ? "var(--color-primary)"
                      : "var(--color-text-main)",
                  textDecoration: pathname === "/calendar" ? "underline" : "none",
                  whiteSpace: "nowrap",
                }}
              >
                Calendar
              </Link>

              {isStaffOrAdmin && (
                <>
                  <Link
                    href="/admin"
                    aria-current={pathname === "/admin" ? "page" : undefined}
                    style={{
                      color:
                        pathname === "/admin"
                          ? "var(--color-primary)"
                          : "var(--color-text-main)",
                      textDecoration: pathname === "/admin" ? "underline" : "none",
                      whiteSpace: "nowrap",
                    }}
                  >
                    Booking Queue
                  </Link>
                  <Link
                    href="/archive"
                    aria-current={pathname === "/archive" ? "page" : undefined}
                    style={{
                      color:
                        pathname === "/archive"
                          ? "var(--color-primary)"
                          : "var(--color-text-main)",
                      textDecoration: pathname === "/archive" ? "underline" : "none",
                      whiteSpace: "nowrap",
                    }}
                  >
                    Event Archive
                  </Link>
                  <Link
                    href="/members"
                    aria-current={pathname === "/members" ? "page" : undefined}
                    style={{
                      color:
                        pathname === "/members"
                          ? "var(--color-primary)"
                          : "var(--color-text-main)",
                      textDecoration: pathname === "/members" ? "underline" : "none",
                      whiteSpace: "nowrap",
                    }}
                  >
                    Member Hub
                  </Link>
                </>
              )}

              {user.role === "ADMIN" && (
                <Link
                  href="/users"
                  aria-current={pathname === "/users" ? "page" : undefined}
                  style={{
                    color:
                      pathname === "/users"
                        ? "var(--color-primary)"
                        : "var(--color-text-main)",
                    textDecoration: pathname === "/users" ? "underline" : "none",
                    whiteSpace: "nowrap",
                  }}
                >
                  Manage Users
                </Link>
              )}

              {canSeeEditorialHub && (
                <a
                  href="https://editorial.evbooking.link"
                  style={{
                    color: "var(--color-text-main)",
                    textDecoration: "none",
                    whiteSpace: "nowrap",
                  }}
                >
                  Editorial Hub
                </a>
              )}

              <a
                href="https://gdportal.gdg.travel/auth/sso/saml/dcthomson"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  padding: "4px 10px",
                  borderRadius: "4px",
                  backgroundColor: "var(--color-primary)",
                  color: theme === "dark" ? "#0f141a" : "#ffffff",
                  textDecoration: "none",
                  fontSize: "12px",
                  fontWeight: 600,
                }}
              >
                Book Travel
                <span className="sr-only"> (opens in new tab)</span>
              </a>
            </nav>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            style={{
              background: "var(--color-bg-subtle)",
              border: "1px solid var(--color-border)",
              borderRadius: "4px",
              padding: "4px 10px",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
              color: "var(--color-text-main)",
            }}
          >
            {theme === "dark" ? " Light" : " Dark"}
          </button>

          {user && (
            <>
              <span
                style={{
                  fontSize: "11px",
                  padding: "2px 8px",
                  borderRadius: "3px",
                  backgroundColor: "var(--color-primary-light)",
                  color: "var(--color-primary)",
                  fontWeight: 600,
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
            </>
          )}
        </div>
      </div>
    </header>
  );
}
