# Energy Video Production Desk (`evbooking.link`)

**Current Version:** `1.9.9`  
**Stack:** Next.js 15 (App Router), TypeScript, Cloudflare Pages & Workers Edge Runtime, Cloudflare D1 (SQLite), Cloudflare Workers AI, and Resend Email API.

---

## Current Capabilities (`v1.9.9`)

- **Typography & Build Reliability:** Loads **Figtree** and **Barlow Condensed** via Google Fonts stylesheet links in `app/layout.tsx` and CSS variables in `app/globals.css` without triggering build-time `next/font/google` compilation errors.
- **Brands & Reference Prefixes:** Energy Voice (`EV-`), E-FWD (`EFWD-`), Bunkered (`BUNK-`), and Scots Mag (`SM-`), with brand-specific podcast defaults.
- **Locations & Studio Presets:** Physical Location (OpenStreetMap lookup), Aberdeen Studio, Dundee Studio, Fleet Street, and Riverside/Zencastr.
- **Frame.io Direct Review Link & Post-Event Workflow:** Prominent **Frame.io Direct Review Link** card and **Open Frame.io Review** / **View Frame Assets** actions when a Frame.io URL is present, automatic 24-hour post-event transition to `Awaiting Assets`, completion sign-off (`Event Complete`), and a full-history `Event Archive` view.
- **Production Calendar & Diary:** Interactive schedule calendar with accessible Holiday and Travel diary entries and Workers AI natural-language intake.
- **Strict No-Emoji Policy & Security:** Enforced via GitHub Actions (`.github/workflows/block-emojis.yml`), Edge rate limiting (`lib/rate-limit.ts`), and RFC 9116 `security.txt`.

---

## Future Roadmap

- **HubSpot Outbound Status Sync:** Push booking approval status, Frame.io review URLs, and `Event Complete` milestones from commercial bookings back to linked HubSpot Deals.
- **Trello or Monday.com Integration (Either / Or):** Adopt either Trello or Monday.com as the single external production board integration (replacing the temporary `staffMasterUrl` link field).
- **Frame.io Webhook Auto-Completion:** Automatically mark `Assets in Review` bookings as `Event Complete` when approved in Frame.io.
- Production review section updates (streamlined review workflow and deliverable sign-off)
- Automated email triggers for production review updates and status transitions
