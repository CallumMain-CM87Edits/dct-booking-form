# Changelog — Energy Video Production Desk (`evbooking.link`)

## [1.9.1] — 2026-12-14 (RFC 9116 `security.txt` Addition)
### Added
- **Vulnerability Disclosure Metadata (`public/.well-known/security.txt`, `public/security.txt`):**
  - Added RFC 9116 compliant `security.txt` files served at both `/.well-known/security.txt` and `/security.txt` with `Contact`, `Expires`, `Preferred-Languages`, and `Canonical` fields.

---

## [1.9.0] — 2026-12-12 (Brand Visual & Backend Hardening Release)
### Changed
- **Energy Voice Brand Identity (`app/layout.tsx`, `app/globals.css`, `components/booking-form.module.css`):**
  - Replaced default template styling with Energy Voice Orange (`#F04C23`) primary tokens, a warm editorial stone canvas (`#F6F5F2`), and distinct E-FWD teal brand accents (`#0F766E`).
  - Paired Google Fonts **Barlow Condensed** (headings, desk kickers, booking references) with **Figtree** (body, forms, tables) and tabular numerals (`tabular-nums`) for dates and 24-hour times.
  - Consolidated `/new` from 10 individual boxes into 4 structured desk sections (*Production Brief & Series*, *Schedule & Location*, *Crew & Deliverables*, and a collapsible *Reference Links & Meeting Transcripts* drawer) and replaced Unicode symbols/sparkle emojis with crisp SVG icons.
- **Form & Location Stability (`components/booking-form.tsx`, `components/location-search.tsx`):**
  - Removed the `key` remount on `<LocationSearch>` so typing or AI auto-fill never tears down input/dropdown state.
  - Updated quick-date buttons (`Today`, `Tmrw`, `+1 Wk`) to format dates in UK local time (`Europe/London`).
- **Centralized Email Helper & Edge Rate Limiting (`lib/resend.ts`, `lib/rate-limit.ts`, `app/api/ai/booking-assist/route.ts`):**
  - Added sliding-window edge rate limiting on `/api/ai/booking-assist` to protect Workers AI quota from automated bot bursts.
  - Extracted shared Resend HTTP dispatch, test-mode override banner, and HTML escaping into `lib/resend.ts`.
  - Refined conflict sorting in `lib/conflicts.ts` so `Approved` booking overlaps surface ahead of `Pending` overlaps.

---

## [1.8.0] — 2026-12-11 (Phase 2 Release)
### Added
- **Crew & Photographer Double-Booking Guard (`lib/conflicts.ts`, `app/api/bookings/conflicts/route.ts`):**
  - Live schedule overlap detection on `/new` when selecting start/end dates and 24-hour call times.
  - Dedicated Photographer Conflict warning when `Photographer Required` overlaps with another booking requesting Eve Conroy.
  - Crew assignment conflict badges (`Booked (N)`) and warning banners on `/bookings/[reference]`.
- **Automated Frame.io & Event Images Email Alerts (`lib/asset-notifications.ts`, `app/api/bookings/[id]/route.ts`):**
  - Sends *"A Frame.IO share link for review has been added to your booking."* when a new Frame.io Review URL is saved.
  - Sends *"Event images have been added to your booking."* when a new SharePoint / Event Images URL is saved.

---

## [1.7.1] — 2026-12-11 (Phase 1 Release)
### Added
- Natural-language booking creator on `/` and `/new` via Cloudflare Workers AI (`env.AI`), full 24-hour clock slot selection (`00:00`–`23:45`), My Bookings default sorting/pagination, requester Amend/Postpone (+6m)/Cancel actions, and HMAC password reset.
