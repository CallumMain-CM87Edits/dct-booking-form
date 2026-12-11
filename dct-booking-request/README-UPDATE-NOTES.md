# Major Update Bundle — EV Booking System

## Included Files & Changes
1. **`app/forgot-password/page.tsx`** (NEW — fixes the `/forgot-password` 404 error):
   - Provides the public password reset request form calling `POST /api/auth/forgot-password`.
2. **`app/reset-password/page.tsx`**:
   - Wraps `useSearchParams()` in `<Suspense>` so `?token=...` links from reset emails open reliably on Cloudflare Pages.
3. **`app/login/page.tsx`**:
   - Removes the DC Thomson reference from the sign-in prompt.
   - Adds a 15-second request timeout and hard navigation redirect so the Sign In button never hangs.
4. **`middleware.ts`**:
   - Uses `dct_session` directly without Edge-incompatible imports and permits `/login`, `/forgot-password`, and `/reset-password` publicly.
5. **`types/booking.ts` & `lib/utils.ts`**:
   - Adds the `"Postponed"` status category and `addSixMonthsIsoDate()` helper.
6. **`app/api/bookings/[id]/route.ts` & `app/bookings/[reference]/page.tsx`**:
   - Allows `BOOKING`-role users to **Amend**, **Postpone (+6 Months)** (automatically advancing `date` and `endDate` by 6 months), or **Cancel** their own bookings.
7. **`app/page.tsx`**:
   - Defaults dashboard view to **My Bookings** with a one-click toggle to **All Bookings**.
   - Adds a clickable **Postponed** summary filter card and dropdown option.
8. **`app/users/page.tsx` & `app/api/users/force-reset/route.ts`**:
   - Hides the bulk upload card (`SHOW_BULK_IMPORT = false`).
   - Adds a **Force Password Reset** action button per user that resets their password in D1 (`must_change_password = 1`) and emails them.
