# Changelog — Energy Video Production System

## [v1.7.1] - 2026-12-10
### Added
- **Self-Service Login Password Reset (`app/login/page.tsx`, `app/reset-password/page.tsx`, `app/api/auth/forgot-password/route.ts`):**
  - Added "Forgot password?" option directly on the sign-in card.
  - Sends 30-minute HMAC-signed password reset links via Resend with Outlook-safe `<table>` button markup and plain-text fallback URLs.
- **Admin-Only Silent CSV Bulk Upload (`app/bulk-upload/page.tsx`, `components/bulk-booking-upload.tsx`, `app/api/bookings/bulk/route.ts`, `lib/csv-bulk.ts`):**
  - Two-step **Verify CSV → Confirm & Import** workflow with line-by-line validation, duplicate checks, downloadable verification/receipt CSVs, and **zero** email notifications.
- **Pre-Build Typecheck Gate (`package.json`, `ARCHITECTURE.md`):**
  - `npm run build` now executes `tsc --noEmit` prior to `next build`.

### Fixed
- **Legacy Salt & Hash Compatibility (`lib/auth.ts`, `lib/db.ts`):** Synchronized `salt` and `password_hash` across hex/Base64URL formats and D1 user updates.
- **Outlook Email Buttons (`lib/email.ts`):** Upgraded booking notification CTAs to `<table>` button cells with clickable fallback links.
