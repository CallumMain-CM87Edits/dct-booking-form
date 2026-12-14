# Energy Video Production Desk (`evbooking.link`)

**Current Version:** `1.9.2`  
**Stack:** Next.js 15 (App Router), TypeScript, Cloudflare Pages & Workers Edge Runtime, Cloudflare D1 (SQLite), Cloudflare Workers AI, and Resend Email API.

---

## Included in `v1.9.2`

- **Brand Palette & Typography:** Energy Voice Orange (`#F04C23`) primary tokens, E-FWD secondary accents (`#0F766E`), and Google Fonts **Barlow Condensed** + **Figtree** (`tabular-nums` for dates and 24-hour times).
- **Strict TypeScript Hardening:** Typed `.json()` payloads across `components/booking-form.tsx`, `app/bookings/[reference]/page.tsx`, `app/api/ai/booking-assist/route.ts`, and `components/location-search.tsx`.
- **Edge Rate Limiting & Conflict Guard:** Rate limiting on `/api/ai/booking-assist` (`lib/rate-limit.ts`), conflict sorting (`lib/conflicts.ts`), and automated Frame.io / Event Images email notifications (`lib/asset-notifications.ts`).
- **Vulnerability Disclosure:** RFC 9116 `security.txt` available at `/.well-known/security.txt` and `/security.txt`.
