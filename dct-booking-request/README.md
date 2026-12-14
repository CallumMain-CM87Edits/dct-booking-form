# Energy Video Production Desk (`evbooking.link`)

**Current Version:** `1.9.1`  
**Stack:** Next.js 15 (App Router), TypeScript, Cloudflare Pages & Workers Edge Runtime, Cloudflare D1 (SQLite), Cloudflare Workers AI, and Resend Email API.

---

## Design & Architecture (`v1.9.1`)

- **Brand Palette & Typography:** Built around **Energy Voice Orange** (`#F04C23`) with **E-FWD** secondary accents (`#0F766E`), pairing Google Fonts **Barlow Condensed** (display headings and booking references) with **Figtree** (forms, tables, and briefs).
- **Brief-to-Booking Intake (Cloudflare Workers AI):** Plain-English shoot descriptions auto-populate Brand, E-FWD Series Format, Scope, Dates, 24-Hour Times, Venue Geocoding, Deliverables, and Photographer flags, protected by edge rate limiting (`lib/rate-limit.ts`).
- **Crew & Photographer Double-Booking Guard (`lib/conflicts.ts`):** Flags overlapping `Approved` and `Pending` shoots, Eve Conroy photographer overlaps, and already-assigned crew members (`Booked (N)`).
- **Automated Review & Asset Alerts (`lib/asset-notifications.ts`):** Notifies requesters automatically when a Frame.io review link or SharePoint event images link is added to a booking.
- **Security Policy (`public/.well-known/security.txt`):** Includes RFC 9116 vulnerability disclosure contact metadata at `/.well-known/security.txt` and `/security.txt`.

---

## Cloudflare Pages Configuration

1. **Bindings (`Settings -> Functions`):**
   - **D1 Database Binding:** Variable name `DB` -> bound to your D1 database.
   - **Workers AI Binding:** Variable name `AI` -> bound to Cloudflare Workers AI.
2. **Environment Variables (`Settings -> Environment variables`):**
   - `RESEND_API_KEY`: Your Resend API key for transactional emails.
   - `EMAIL_FROM`: Verified sender address (e.g., `Energy Video Production Desk <noreply@evbooking.link>`).
   - `AUTH_SECRET` (or `JWT_SECRET`): Secret key used for session cookies and HMAC password-reset links.
   - `WORKERS_AI_MODEL` *(Optional)*: Defaults to `@cf/meta/llama-3.3-70b-instruct-fp8-fast`.

---

## Roadmap

- **Phase 1 (Complete):** Core intake, approvals, self-service amend/postpone/cancel, dashboard pagination/sorting, password reset, and Workers AI booking intake.
- **Phase 2 (Complete — v1.8.0 / v1.9.1):** Crew & photographer double-booking detection, Frame.io / Event Images email alerts, Energy Voice `#F04C23` visual overhaul, edge rate limiting, and RFC 9116 `security.txt`.
- **Phase 3 (Longer-Term):**
  - Dynamic subscribable `.ics` webcal calendar feeds for Outlook & Apple Calendar.
  - Trello / Monday.com & Hootsuite integrations, plus Frame.io V4 webhook sync.
  - Microsoft 365 / Entra ID Single Sign-On (SSO).
