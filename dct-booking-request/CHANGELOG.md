# Changelog — Energy Video Production System (`evbooking.link`)

## [1.8.0] — 2026-12-11 (Phase 2 Release)
### Added
- **Crew & Photographer Double-Booking Guard (`lib/conflicts.ts`, `app/api/bookings/conflicts/route.ts`):**
  - Live schedule overlap detection on `/new` when selecting start/end dates and 24-hour call times.
  - Dedicated Photographer Conflict warning when `Photographer Required` overlaps with another booking requesting Eve Conroy.
  - Crew assignment conflict badges (`Booked (N)`) and warning banners on `/bookings/[reference]` when assigning staff already scheduled on an overlapping shoot.
- **Automated Frame.io & Event Images Email Alerts (`lib/asset-notifications.ts`, `app/api/bookings/[id]/route.ts`):**
  - Sends an email alert to the booking requester when a new **Frame.io Review URL** is saved: *"A Frame.IO share link for review has been added to your booking."*
  - Sends an email alert to the booking requester when a new **SharePoint / Event Images URL** is saved: *"Event images have been added to your booking."*
  - Sends a combined alert if both links are added in the same update.

---

## [1.7.1] — 2026-12-11 (Phase 1 Release)
### Added
- **Natural-Language Booking Creator (`app/api/ai/booking-assist/route.ts`, `components/booking-form.tsx`, `components/location-search.tsx`, `app/page.tsx`):**
  - Native Cloudflare Workers AI (`env.AI`) intake on both `/` (**✨ Book with AI**) and `/new` (**✨ Create Booking with AI**) with deterministic date resolution, E-FWD format matching, photographer detection, and automatic venue geocoding.
- **Full 24-Hour Clock Time Slots (`components/booking-form.tsx`):**
  - Start and End Time inputs now cover `00:00` through `23:45` in 15-minute increments.
- **Main Dashboard Sorting & Pagination (`app/page.tsx`):**
  - Defaults to **My Bookings**, sorted by **Next Booking Set to Happen**, paginated at **15 records per page**, with a **Postponed** filter card.
- **Approvals & Self-Service Controls (`app/bookings/[reference]/page.tsx`, `app/api/bookings/[id]/route.ts`, `app/admin/page.tsx`):**
  - Requester self-service **Amend**, **Postpone (+6 Months)**, and **Cancel** actions.
  - Tier 1 (`ADMIN`) and Tier 2 (`AV_STAFF`) quick **✓ Approve / ✕ Reject** buttons on individual booking records and submission-ordered `/admin` queue.
- **Authentication & User Admin (`middleware.ts`, `app/login/page.tsx`, `app/forgot-password/page.tsx`, `app/reset-password/page.tsx`, `app/users/page.tsx`, `app/api/users/force-reset/route.ts`):**
  - Fixed `/forgot-password` and HMAC-SHA256 token reset flow, removed DC Thomson login text, hidden bulk CSV user import, and added per-user **Force Password Reset**.
