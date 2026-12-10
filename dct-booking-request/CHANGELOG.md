# Changelog — Energy Video Production System

All notable changes to the Energy Video Production System are documented in this file.

---

## [v1.6.2] - 2026-12-10
### Added
- **Deliverables Specification (`deliverables`):**
  - Added an optional **Deliverables** section on the Booking Request Form (`/new`) for listing expected edits, aspect ratios, cutdowns, and audio/stills outputs.
  - Added inline editing and display on `/bookings/[reference]` plus summary visibility on `/admin` Booking Queue cards.
- **Meeting Notes & Transcripts (`meeting_notes` & `meeting_transcript_url`):**
  - Added an optional **Meeting Notes & Transcripts** section on `/new` supporting both a pasted transcript/notes area (up to 15,000 characters) and a Teams/SharePoint transcript link (`^https?:\/\/.+`).
  - Added inline viewing/editing and an AI-ready `APPEND_MEETING_NOTES` / `UPDATE_DELIVERABLES` PATCH action on `/api/bookings/[id]` for future Workers AI automation.

### Changed
- **Version Alignment (`package.json` & `CHANGELOG.md`):** Reset release version numbering to `1.6.2` to align directly with `dct-booking-request` (`1.1.0` -> `1.6.2`).

---

## [v1.6.1] - 2026-12-09
### Added
- **Staff Master Excel SharePoint Link (`staff_master_url`):**
  - Added an optional **Staff Master Excel File** SharePoint URL section on `/new` and manual backend editing on `/bookings/[reference]`.
  - Added a `Staff Master` tag indicator on `/admin` Booking Queue cards.
- **SVG Logo Support:** Updated `components/nav-bar.tsx` and `app/globals.css` to use `/brand-logo.svg` with clean `filter: invert(1)` rendering in dark mode.

---

## [v1.6.0] - 2026-12-09
### Added
- **Light & Dark Mode Toggle:** Added a one-click theme toggle in the top navigation bar with OS preference detection (`prefers-color-scheme`), `localStorage` persistence, and a zero-flash pre-render script in `app/layout.tsx`.
- **Colour-Blind Safe Dual-Coded Status System:** Added non-color symbols and prefixes (`✓ Approved`, `◷ Pending`, `✎ Amended`, `✕ Rejected`) alongside distinct border styles and high-contrast tokens across the Dashboard, Production Calendar, Booking Queue, and Booking Detail pages.
- **WCAG AA Accessibility & Keyboard Navigation:** Added skip-to-content link, `:focus-visible` outlines, `htmlFor`/`id` label associations, `aria-invalid`/`role="alert"` validation, `aria-pressed` filter tabs, `aria-live="polite"` feedback, and `@media (prefers-contrast: more)`.

### Changed
- **Travel Booking Button Label:** Simplified button text to **"Book Travel"** across the navigation bar and Dashboard quick actions.

---

## [v1.5.0] - 2026-12-09
### Added
- **E-FWD Series / Format Selector:** Added conditional required dropdown when `E-FWD` is selected (`Big Step FWD`, `FWD Thinking`, `Mega Moment`, `Cinematic Adverts`, `Show Floor Record`, `Editorial`).
- **Search Engine Blocking:** Added `noindex, nofollow` metadata in `app/layout.tsx`, `Disallow: /` in `public/robots.txt`, and `X-Robots-Tag` HTTP headers in `next.config.ts`.

---

## [v1.4.0] - 2026-12-09
### Added
- **Production Operations Dashboard (`/`):** Weekly schedule panels, reporting counters, live booking search, and GD Portal travel booking link.
- **Dedicated Booking Request Route (`/new`) & Unique Booking URLs (`/bookings/[reference]`):** Added dynamic Edge-rendered detail pages, Frame.io/SharePoint deliverable links, and live Booking Queue search.

---

## [v1.3.0] - 2026-12-09
### Added
- **Production Schedule Calendar (`/calendar`):** Monthly grid view with multi-day event spanning (`end_date`) and crew assignment drawer.

---

## [v1.2.0] - 2026-12-08
### Added
- **Three-Tier Role-Based Access Control:** `ADMIN`, `AV_STAFF`, and `BOOKING` user roles with PBKDF2 password hashing, HTTP-only signed session cookies, forced first-login password resets, and `/users` management.

---

## [v1.1.0] - 2026-12-08
### Added
- Initial release of the Energy Video Production System on Next.js 15 (Edge Runtime) + Cloudflare Pages + Cloudflare D1.
