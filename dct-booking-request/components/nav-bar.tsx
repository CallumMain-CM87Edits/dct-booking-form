"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { SessionUser } from "@/lib/auth";
import { readJsonResponse } from "@/lib/http-json";
import styles from "./nav-bar.module.css";

export function NavBar() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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
    setMobileMenuOpen(false);
  }, [pathname]);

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
    setMobileMenuOpen(false);
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.push("/login");
    router.refresh();
  };

  const navItems = [
    { href: "/", label: "Dashboard" },
    { href: "/new", label: "New Request" },
    { href: "/calendar", label: "Calendar" },
    { href: "/admin", label: "Booking Queue" },
    { href: "/members", label: "Member Hub" },
    { href: "/archive", label: "Event Archive" },
  ];

  const isRouteActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link
          href="/"
          aria-label="Energy Video Production System — Home Dashboard"
          className={styles.brandLink}
        >
          <img
            src="/brand-logo.svg"
            alt=""
            aria-hidden="true"
            className="brand-logo"
          />
          <span className={styles.brandTitle}>
            Energy Video Production System
          </span>
        </Link>

        {/* Desktop Navigation */}
        <div className={styles.desktopArea}>
          {user && (
            <nav aria-label="Primary navigation" className={styles.desktopNav}>
              {navItems.map((item) => {
                const active = isRouteActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`${styles.navLink} ${
                      active ? styles.navLinkActive : ""
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}

              {user.role === "ADMIN" && (
                <Link
                  href="/users"
                  aria-current={isRouteActive("/users") ? "page" : undefined}
                  className={`${styles.navLink} ${
                    isRouteActive("/users") ? styles.navLinkActive : ""
                  }`}
                >
                  Manage Users
                </Link>
              )}

              <a
                href="https://gdportal.gdg.travel/auth/sso/saml/dcthomson"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.travelBtn}
              >
                Book Travel
                <span className="sr-only"> (opens in new tab)</span>
              </a>
            </nav>
          )}

          <div className={styles.utilityGroup}>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              className={styles.themeBtn}
            >
              {theme === "dark" ? "Light" : "Dark"}
            </button>

            {user && (
              <>
                <span className={styles.userBadge}>
                  {user.name} ({user.role.replace("_", " ")})
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className={styles.signOutBtn}
                >
                  Sign Out
                </button>
              </>
            )}
          </div>
        </div>

        {/* Mobile Controls (Theme Toggle + Hamburger Button) */}
        <div className={styles.mobileControls}>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            className={styles.themeBtn}
          >
            {theme === "dark" ? "Light" : "Dark"}
          </button>

          {user && (
            <button
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-primary-nav"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className={styles.hamburgerBtn}
            >
              {mobileMenuOpen ? (
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              ) : (
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </svg>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Expandable Mobile Hamburger Drawer */}
      {user && mobileMenuOpen && (
        <div id="mobile-primary-nav" className={styles.mobileDrawer}>
          <nav aria-label="Mobile navigation" className={styles.mobileNavList}>
            {navItems.map((item) => {
              const active = isRouteActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`${styles.mobileNavLink} ${
                    active ? styles.mobileNavLinkActive : ""
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            {user.role === "ADMIN" && (
              <Link
                href="/users"
                aria-current={isRouteActive("/users") ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={`${styles.mobileNavLink} ${
                  isRouteActive("/users") ? styles.mobileNavLinkActive : ""
                }`}
              >
                Manage Users
              </Link>
            )}

            <a
              href="https://gdportal.gdg.travel/auth/sso/saml/dcthomson"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileMenuOpen(false)}
              className={styles.mobileTravelLink}
            >
              Book Travel
              <span className="sr-only"> (opens in new tab)</span>
            </a>
          </nav>

          <div className={styles.mobileAccountFooter}>
            <span className={styles.userBadge}>
              {user.name} ({user.role.replace("_", " ")})
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className={styles.signOutBtn}
            >
              Sign Out
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
