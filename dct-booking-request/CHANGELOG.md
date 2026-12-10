# Changelog — Energy Video Production System

All notable changes to the Energy Video Production System are documented in this file.

---

## [v1.7.0] - 2026-12-10
### Added
- **Automated Email Notifications via Resend (`lib/email.ts`):**
  - Sends new-booking alerts to all `ADMIN` users in D1 upon submission, plus an automatic copy to **Eve Conroy** (looked up dynamically in D1) whenever `photographerRequired` is checked.
  - Sends approval, amendment-request (including production team notes), and cancellation/rejection notifications directly to the booking submitter (`requesterEmail` and `createdByEmail`).
  - Sets `reply_to` dynamically to all `ADMIN` users in D1.
  - Supports an optional `EMAIL_TEST_OVERRIDE` Cloudflare Pages variable so all outgoing emails and `.ics` invites route exclusively to a test inbox during QA without altering database user accounts.
- **RFC 5545 Outlook & Teams Calendar Invites (`lib/ics.ts`):**
  - Attaches a standard `.ics` (`METHOD:REQUEST`) calendar invitation on **Approved** bookings to all `ADMIN` users, the encrypted `TEAM_CALENDAR_EMAIL` shared mailbox, the booking submitter, and **Eve Conroy** (when `photographerRequired` is enabled).
  - Attaches a matching `.ics` (`METHOD:CANCEL`) calendar cancellation notice when a previously approved booking is rejected/cancelled so Outlook and Teams automatically remove the event from calendars.

### Changed
- **Login Page Branding (`app/login/page.tsx`):** Updated sign-in heading and subtitle to **"Sign in to Energy Video Production System"** with `/brand-logo.svg` dark-mode inversion.

---

## [v1.6.2] - 2026-12-10
### Added
- **Deliverables Specification (`deliverables`):**
  - Added an optional **Deliverables** section on the Booking Request Form (`/new`) and inline editing on `/bookings/[reference]`.
- **Meeting Notes & Transcripts (`meeting_notes` & `meeting_transcript_url`):**
  - Added an optional **Meeting Notes & Transcripts** section on `/new` supporting both a pasted transcript/notes area and a Teams/SharePoint transcript link (`^https?:\/\/.+`), plus an AI-ready `APPEND_MEETING_NOTES` PATCH action.

### Changed
- **Version Alignment (`package.json` & `CHANGELOG.md`):** Reset release version numbering to `1.6.2`.

---

## [v1.6.1] - 2026-12-09
### Added
- **Staff Master Excel SharePoint Link (`staff_master_url`):** Added optional SharePoint URL field on `/new`, manual backend editing on `/bookings/[reference]`, and `Staff Master` queue tag on `/admin`.
- **SVG Logo Support:** Updated `components/nav-bar.tsx` and `app/globals.css` to use `/brand-logo.svg` with clean `filter: invert(1)` rendering in dark mode.

---

## [v1.6.0] - 2026-12-09
### Added
- **Light & Dark Mode Toggle:** OS-aware theme switcher with `localStorage` persistence and zero-flash pre-render script.
- **Colour-Blind Safe Dual-Coded Status System & WCAG AA Accessibility:** Added non-color status symbols (`✓`, `◷`, `✎`, `✕`), high-contrast tokens, skip-to-content link, and full ARIA/label support.

---

## [v1.5.0] - 2026-12-09
### Added
- **E-FWD Series / Format Selector** and **Search Engine Blocking** (`noindex, nofollow`, `robots.txt`, `X-Robots-Tag`).

---

## [v1.4.0] - 2026-12-09
### Added
- **Production Operations Dashboard (`/`)**, dedicated `/new` route, unique `/bookings/[reference]` URLs, Frame.io/SharePoint links, and Booking Queue search.

---

## [v1.3.0] - 2026-12-09
### Added
- **Production Schedule Calendar (`/calendar`)** with multi-day event spanning and crew assignment drawer.

---

## [v1.2.0] - 2026-12-08
### Added
- **Three-Tier Role-Based Access Control** (`ADMIN`, `AV_STAFF`, `BOOKING`) with PBKDF2 hashing and forced first-login password resets.

---

## [v1.1.0] - 2026-12-08
### Added
- Initial release of the Energy Video Production System on Next.js 15 (Edge Runtime) + Cloudflare Pages + Cloudflare D1.
