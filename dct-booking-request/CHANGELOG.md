# Changelog — Energy Video Production System

All notable changes to the Energy Video Production System are documented in this file.

---

## [v6.1.0] - 2026-12-09
### Added
- **Staff Master Excel SharePoint Link (`staff_master_url`):**
  - Added an optional, dedicated **Staff Master Excel Sheet (SharePoint Link)** section on the Booking Request Form (`/new`) accepting a SharePoint URL (`https://...`).
  - Added backend manual editing and one-click launch controls on `/bookings/[reference]` alongside the Frame.io and SharePoint deliverable links.
  - Added a `Staff Master` badge indicator on `/admin` Booking Queue cards when a link is attached.
- **SVG Logo Support:** Updated `components/nav-bar.tsx` and `app/globals.css` to use `/brand-logo.svg` with clean `filter: invert(1)` rendering in dark mode.

---

## [v6.0.0] - 2026-12-09
### Added
- **Light & Dark Mode Toggle:** Added a one-click theme toggle in the top navigation bar with OS preference detection (`prefers-color-scheme`), `localStorage` persistence, and a zero-flash pre-render script in `app/layout.tsx`.
- **Colour-Blind Safe Dual-Coded Status System:** Added non-color symbols and prefixes (`✓ Approved`, `◷ Pending`, `✎ Amended`, `✕ Rejected`) alongside distinct border styles and high-contrast tokens across the Dashboard, Production Calendar, Booking Queue, and Booking Detail pages.
- **WCAG AA Accessibility & Keyboard Navigation:**
  - Added a "Skip to main content" link and global `:focus-visible` outlines.
  - Associated `<label htmlFor="...">` and `id` attributes across the Booking Form, Booking Detail deliverable links, and inline amendment controls.
  - Added `aria-invalid`, `role="alert"` validation messaging, `aria-pressed` filter tabs, `aria-live="polite"` status feedback, and screen-reader indicators (`(opens in new tab)`) on external links.
  - Added `@media (prefers-contrast: more)` rules in `app/globals.css`.
- **Release Changelog (`CHANGELOG.md`):** Added structured version history tracking.

### Changed
- **Travel Booking Button Label:** Simplified button text from "Travel Booking ↗" / "Book Travel (GD Portal) ↗" to **"Book Travel"** across the navigation bar and Dashboard quick actions.

---

## [v5.0.0] - 2026-12-09
### Added
- **E-FWD Series / Format Selector:** Added conditional required dropdown when `E-FWD` is selected (`Big Step FWD`, `FWD Thinking`, `Mega Moment`, `Cinematic Adverts`, `Show Floor Record`, `Editorial`).
- **Search Engine Blocking:** Added `noindex, nofollow` metadata in `app/layout.tsx`, `Disallow: /` in `public/robots.txt`, and `X-Robots-Tag` HTTP headers in `next.config.ts`.

---

## [v4.0.0] - 2026-12-09
### Added
- **Production Operations Dashboard (`/`):** Added weekly schedule panels, reporting summary counters, live booking search, and GD Portal travel booking link.
- **Dedicated Booking Request Route (`/new`):** Moved the booking submission form to `/new`.
- **Unique Booking Reference URLs (`/bookings/[reference]`):** Added dynamic Edge-rendered detail pages with one-click direct URL copy.
- **Post-Booking Deliverable Links:** Added `frameio_url` and `sharepoint_url` columns in D1 with save/launch controls on booking detail pages.
- **Booking Queue Search:** Added live search across references, requesters, keywords, locations, and assigned crew on `/admin`.

---

## [v3.0.0] - 2026-12-09
### Added
- **Production Schedule Calendar (`/calendar`):** Monthly grid view with multi-day event spanning, status legend, and interactive crew assignment drawer.
- **Multi-Day Booking Support:** Added `end_date` to D1 and date-range validation on the booking form.
- **Staff Assignment:** Added multi-select crew assignment for `ADMIN` and `AV_STAFF` roles.

---

## [v2.0.0] - 2026-12-08
### Added
- **Three-Tier Role-Based Access Control:** `ADMIN`, `AV_STAFF`, and `BOOKING` user roles with PBKDF2 password hashing, HTTP-only signed session cookies, and forced first-login password resets.
- **User Management (`/users`):** Admin interface to create, reset, and remove user accounts.

---

## [v1.0.0] - 2026-12-08
### Added
- Initial release of the Energy Video Production System on Next.js 15 (Edge Runtime) + Cloudflare Pages + Cloudflare D1.
