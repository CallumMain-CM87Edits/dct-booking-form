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
        res.ok ? readJsonResponse<{ user?: SessionUser }>(res) : Promise.resolve(null)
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

  const navLinks = [
    { href: "/", label: "Dashboard" },
    { href: "/new", label: "New Request" },
    { href: "/calendar", label: "Calendar" },
    { href: "/admin", label: "Booking Queue" },
    { href: "/members", label: "Member Hub" },
    { href: "/archive", label: "Event Archive" },
  ];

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
          minHeight: "54px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
          padding: "8px 24px",
          flexWrap: "wrap",
        }}
      >
        <Link
          href="/"
          aria-label="Energy Video Production System — Home Dashboard"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "10px",
            textDecoration: "none",
            color: "var(--color-text-main)",
            flexShrink: 0,
          }}
        >
          <img
            src="/brand-logo.svg"
            alt=""
            aria-hidden="true"
            className="brand-logo"
          />
          <span
            style={{
              fontSize: "14px",
              fontWeight: 700,
              whiteSpace: "nowrap",
            }}
          >
            Energy Video Production System
          </span>
        </Link>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          {user && (
            <nav
              aria-label="Primary navigation"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                fontSize: "13px",
                fontWeight: 600,
                flexWrap: "wrap",
              }}
            >
              {navLinks.map((item) => {
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    style={{
                      padding: "4px 7px",
                      borderRadius: "4px",
                      color: isActive
                        ? "var(--color-primary)"
                        : "var(--color-text-main)",
                      backgroundColor: isActive
                        ? "var(--color-primary-light)"
                        : "transparent",
                      textDecoration: "none",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.label}
                  </Link>
                );
              })}

              {user.role === "ADMIN" && (
                <Link
                  href="/users"
                  aria-current={pathname === "/users" ? "page" : undefined}
                  style={{
                    padding: "4px 7px",
                    borderRadius: "4px",
                    color:
                      pathname === "/users"
                        ? "var(--color-primary)"
                        : "var(--color-text-main)",
                    backgroundColor:
                      pathname === "/users"
                        ? "var(--color-primary-light)"
                        : "transparent",
                    textDecoration: "none",
                    whiteSpace: "nowrap",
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
                  padding: "5px 10px",
                  borderRadius: "4px",
                  backgroundColor: "var(--color-primary)",
                  color: theme === "dark" ? "#0f141a" : "#ffffff",
                  textDecoration: "none",
                  fontSize: "12px",
                  fontWeight: 700,
                  whiteSpace: "nowrap",
                }}
              >
                Book Travel
                <span className="sr-only"> (opens in new tab)</span>
              </a>
            </nav>
          )}

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              paddingLeft: user ? "10px" : "0",
              borderLeft: user ? "1px solid var(--color-border)" : "none",
            }}
          >
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              style={{
                background: "var(--color-bg-subtle)",
                border: "1px solid var(--color-border)",
                borderRadius: "4px",
                padding: "4px 9px",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
                color: "var(--color-text-main)",
                whiteSpace: "nowrap",
              }}
            >
              {theme === "dark" ? "Light" : "Dark"}
            </button>

            {user && (
              <>
                <span
                  style={{
                    fontSize: "11px",
                    padding: "3px 8px",
                    borderRadius: "4px",
                    backgroundColor: "var(--color-primary-light)",
                    color: "var(--color-primary)",
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                  }}
                >
                  {user.name} ({user.role.replace("_", " ")})
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  style={{
                    background: "var(--color-bg-card)",
                    border: "1px solid var(--color-border)",
                    borderRadius: "4px",
                    padding: "4px 9px",
                    fontSize: "12px",
                    fontWeight: 600,
                    cursor: "pointer",
                    color: "var(--color-text-subtle)",
                    whiteSpace: "nowrap",
                  }}
                >
                  Sign Out
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
