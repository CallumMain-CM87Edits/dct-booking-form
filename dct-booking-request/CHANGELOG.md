# Changelog — Energy Video Production Desk (`evbooking.link`)

## [1.9.2] — 2026-12-14 (Strict TypeScript `unknown` & `{}` Fixes)
### Fixed
- **Strict TypeScript Narrowing (`components/booking-form.tsx`, `app/bookings/[reference]/page.tsx`, `app/api/ai/booking-assist/route.ts`, `components/location-search.tsx`):**
  - Added explicit response/body interfaces on `.json()` calls so `tsc --noEmit` no longer flags `unknown` (`TS18046`) or `{}` (`TS2339`).
  - Preserved all `v1.9.0` and `v1.9.1` visual tokens (`#F04C23`, Barlow Condensed + Figtree), `security.txt`, rate limiting, centralized Resend alerts, and conflict sorting.

---

## [1.9.1] — 2026-12-14 (RFC 9116 `security.txt` Addition)
### Added
- **Vulnerability Disclosure Metadata (`public/.well-known/security.txt`, `public/security.txt`):**
  - Added RFC 9116 compliant `security.txt` files served at both `/.well-known/security.txt` and `/security.txt`.

---

## [1.9.0] — 2026-12-12 (Brand Visual & Backend Hardening Release)
### Changed
- **Energy Voice Brand Identity (`app/layout.tsx`, `app/globals.css`, `components/booking-form.module.css`):**
  - Anchored primary tokens on Energy Voice Orange (`#F04C23`) with a warm editorial stone canvas (`#F6F5F2`) and distinct E-FWD teal accents (`#0F766E`).
  - Paired Google Fonts **Barlow Condensed** (display headings and booking references) with **Figtree** (forms, tables, and briefs) and `tabular-nums` alignment.
  - Consolidated `/new` into 4 structured desk sections and replaced raw Unicode symbols/emojis with SVG icons.
- **Form & Location Stability (`components/booking-form.tsx`, `components/location-search.tsx`):**
  - Removed the `key` remount on `<LocationSearch>` and formatted quick-date presets in UK local time (`Europe/London`).
- **Centralized Email Helper & Edge Rate Limiting (`lib/resend.ts`, `lib/rate-limit.ts`, `app/api/ai/booking-assist/route.ts`):**
  - Added edge rate limiting on `/api/ai/booking-assist` and extracted shared Resend dispatch logic into `lib/resend.ts`.
