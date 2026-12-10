# Changelog — Energy Video Production System

All notable changes to the Energy Video Production System are documented in this file.

---

## [v1.7.0] - 2026-12-10
### Added
- **Automated Email Notifications via Resend (`lib/email.ts`):**
  - Sends new-booking alerts to all `ADMIN` users in D1 upon submission, plus an automatic copy to **Eve Conroy** (matched by name or `econroy@` prefix in D1) whenever `photographerRequired` is checked.
  - Sends approval, amendment-request (including production team notes), and cancellation/rejection notifications directly to the booking submitter (`requesterEmail` and `createdByEmail`).
  - Sets `reply_to` dynamically to all `ADMIN` users in D1.
  - Supports `EMAIL_TEST_OVERRIDE` so all outgoing emails and `.ics` invites route exclusively to a test inbox during QA without altering database user accounts.
- **RFC 5545 Outlook & Teams Calendar Invites (`lib/ics.ts`):**
  - Attaches a standard `.ics` (`METHOD:REQUEST`) calendar invitation on **Approved** bookings to all `ADMIN` users, the encrypted `TEAM_CALENDAR_EMAIL` shared mailbox, the booking submitter, and **Eve Conroy** (when `photographerRequired` is enabled).
  - Attaches a matching `.ics` (`METHOD:CANCEL`) calendar cancellation notice when a previously approved booking is rejected/cancelled.

### Changed
- **Login Page Branding (`app/login/page.tsx`):** Updated sign-in heading and subtitle to **"Sign in to Energy Video Production System"** with `/brand-logo.svg`.
- **Unified Auth & D1 Module Exports (`lib/auth.ts`, `lib/db.ts`, `lib/users.ts`):** Exported all user and session helpers (`UserRole = "ADMIN" | "AV_STAFF" | "BOOKING"`, `getCurrentUser`, `getSessionUserFromRequest`, `findUserByEmail`, `listAllUsers`, `insertUser`, `updateUserPassword`, `deleteUserById`) consistently across all API routes.
