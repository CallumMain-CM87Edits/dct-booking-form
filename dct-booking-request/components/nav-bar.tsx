"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import styles from "./nav-bar.module.css";

interface NavUser {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "AV_STAFF" | "BOOKING" | "EDITORIAL";
}

export function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<NavUser | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const saved =
      typeof window !== "undefined" ? localStorage.getItem("ev_theme") : null;
    if (saved === "dark") {
      setTheme("dark");
      document.documentElement.setAttribute("data-theme", "dark");
    }

    let active = true;
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { user?: NavUser | null } | null) => {
        if (active) setUser(data?.user || null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  if (
    pathname === "/login" ||
    pathname === "/forgot-password" ||
    pathname === "/reset-password"
  ) {
    return null;
  }

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    if (typeof window !== "undefined") {
      localStorage.setItem("ev_theme", next);
      document.documentElement.setAttribute("data-theme", next);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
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
    <header className={styles.header}>
      <div className={styles.inner}>
        <div className={styles.brandBlock}>
          <Link href="/" className={styles.brandLink}>
            <span className={styles.brandBadge}>EV</span>
            <span className={styles.brandTitle}>Energy Voice Production Hub</span>
          </Link>
        </div>

        <nav className={styles.nav} aria-label="Main navigation">
          <Link
            href="/"
            className={`${styles.link} ${pathname === "/" ? styles.activeLink : ""}`}
          >
            Dashboard
          </Link>
          <Link
            href="/new"
            className={`${styles.link} ${pathname === "/new" ? styles.activeLink : ""}`}
          >
            + Book a Job
          </Link>
          <Link
            href="/calendar"
            className={`${styles.link} ${
              pathname.startsWith("/calendar") ? styles.activeLink : ""
            }`}
          >
            Calendar
          </Link>

          {isStaffOrAdmin && (
            <>
              <Link
                href="/admin"
                className={`${styles.link} ${
                  pathname.startsWith("/admin") ? styles.activeLink : ""
                }`}
              >
                Queue
              </Link>
              <Link
                href="/archive"
                className={`${styles.link} ${
                  pathname.startsWith("/archive") ? styles.activeLink : ""
                }`}
              >
                Event Archive
              </Link>
              <Link
                href="/members"
                className={`${styles.link} ${
                  pathname.startsWith("/members") ? styles.activeLink : ""
                }`}
              >
                Member Hub
              </Link>
            </>
          )}

          {user?.role === "ADMIN" && (
            <Link
              href="/users"
              className={`${styles.link} ${
                pathname.startsWith("/users") ? styles.activeLink : ""
              }`}
            >
              Users
            </Link>
          )}

          {canSeeEditorialHub && (
            <a
              href="https://editorial.evbooking.link"
              className={styles.link}
            >
              Editorial Hub
            </a>
          )}
        </nav>

        <div className={styles.actions}>
          <button
            type="button"
            onClick={toggleTheme}
            className={styles.themeBtn}
            aria-label="Toggle theme"
          >
            {theme === "light" ? "Dark" : "Light"}
          </button>

          {user && (
            <>
              <span className={styles.userPill}>
                {user.name} ({user.role})
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className={styles.logoutBtn}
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
