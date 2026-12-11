# Complete Update Bundle — EV Booking System

## Included Files (15 Files)
1. **`types/booking.ts` & `lib/utils.ts`**:
   - Full schema matching `components/booking-form.tsx` and `lib/db.ts` (`startTime`, `endTime`, `locationLatitude`, `locationLongitude`, `staffMasterUrl`, `meetingTranscriptUrl`, `meetingNotes`, `additionalStaff`).
   - Adds `"Postponed"` status + `addSixMonthsIsoDate()` helper.
   - Updates `EFWD_FORMATS` to: `BIG STEP FWD`, `FWD THINKING`, `LINKEDIN CINEMATIC SHOWCASE`, `FWD BUSINESS FILM`, `ENERGY VOICE EVENT & TRADE SHOW VIDEO`.
2. **`middleware.ts`, `app/login/page.tsx`, `app/forgot-password/page.tsx`, `app/reset-password/page.tsx`, `app/api/auth/forgot-password/route.ts`, `app/api/auth/reset-password/route.ts`**:
   - Fixes `/forgot-password` 404 and reset token links (`<Suspense>` + Web Crypto HMAC-SHA256).
   - Removes DC Thomson reference from login page and fixes sign-in button hangs.
3. **`app/api/ai/booking-assist/route.ts`, `components/booking-form.tsx`, `app/page.tsx`**:
   - Uses native Cloudflare Workers AI (`env.AI` binding) for:
     - **✨ AI Brief & Deliverables Assistant** on `/new`.
     - **✨ AI Transcript Drop** on the Dashboard (`/`), allowing commands like *"Here's a meeting transcript, add it to booking 270"*.
4. **`app/page.tsx`, `app/admin/page.tsx`, `app/bookings/[reference]/page.tsx`, `app/api/bookings/[id]/route.ts`**:
   - Adds `Postponed` category (+6-month automatic date shift) and requester self-service **Amend / Postpone / Cancel** controls.
   - Sorts `/admin` queue by submission date (most recently submitted at the top).
   - Adds Tier 1 / Tier 2 quick **✓ Approve** and **✕ Reject** buttons at the top of individual booking pages.
5. **`app/users/page.tsx` & `app/api/users/force-reset/route.ts`**:
   - Hides bulk CSV user import and adds per-user **Force Password Reset** with email notification.
