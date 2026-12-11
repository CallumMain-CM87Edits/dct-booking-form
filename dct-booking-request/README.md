# Energy Video Production System (`evbooking.link`)

**Current Version:** `1.8.0`  
**Stack:** Next.js 15 (App Router), TypeScript, Cloudflare Pages & Workers Edge Runtime, Cloudflare D1 (SQLite), Cloudflare Workers AI, and Resend Email API.

---

## Key Features (v1.8.0)

1. **Natural-Language Booking Intake (Cloudflare Workers AI)**
   - Users can describe a shoot in plain English on the Dashboard (**✨ Book with AI**) or directly on `/new` (**✨ Create Booking with AI**) to auto-populate Brand, E-FWD Series Format, Scope, Dates, 24-Hour Times, Venue Geocoding, Deliverables, and Photographer requirements.
2. **Crew & Photographer Double-Booking Guard**
   - Real-time overlap checks on `/new` flag overlapping shoots and photographer conflicts before submission.
   - `/bookings/[reference]` highlights already-booked production crew members (`Booked (N)`) when assigning staff.
3. **Automated Media & Review Link Notifications**
   - Adding a **Frame.io Review URL** emails the requester: *"A Frame.IO share link for review has been added to your booking."*
   - Adding a **SharePoint / Event Images URL** emails the requester: *"Event images have been added to your booking."*
4. **Role-Based Workflow & Self-Service**
   - Roles: `ADMIN` (Tier 1 Approver), `AV_STAFF` (Tier 2 Approver), and `BOOKING` (Requester).
   - Requesters can **Amend**, **Postpone (+6 Months)**, or **Cancel** their own bookings.
   - Main Dashboard defaults to **My Bookings**, sorted by **Next Booking Set to Happen**, at **15 records per page**.

---

## Cloudflare Pages Configuration

1. **Bindings (`Settings → Functions`):**
   - **D1 Database Binding:** Variable name `DB` → bound to your D1 database.
   - **Workers AI Binding:** Variable name `AI` → bound to Cloudflare Workers AI.
2. **Environment Variables (`Settings → Environment variables`):**
   - `RESEND_API_KEY`: Your Resend API key for transactional emails.
   - `EMAIL_FROM`: Verified sender address (e.g., `Energy Video Booking System <noreply@evbooking.link>`).
   - `AUTH_SECRET` (or `JWT_SECRET`): Secret key used for session cookies and HMAC password-reset links.
   - `WORKERS_AI_MODEL` *(Optional)*: Defaults to `@cf/meta/llama-3.3-70b-instruct-fp8-fast`.

---

## Roadmap

- **Phase 1 (Complete):** Core intake, approvals, self-service amend/postpone/cancel, dashboard pagination/sorting, password reset, and Workers AI booking intake.
- **Phase 2 (Complete — v1.8.0):** Crew & photographer double-booking conflict detection and Frame.io / Event Images email alerts.
- **Phase 3 (Longer-Term):**
  - Dynamic subscribable `.ics` webcal calendar feeds for Outlook & Apple Calendar.
  - Trello board/card synchronization.
  - Microsoft 365 / Entra ID Single Sign-On (SSO).
