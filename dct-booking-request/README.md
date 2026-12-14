# Energy Video Production Desk (`evbooking.link`)

**Current Version:** `1.9.7`  
**Stack:** Next.js 15 (App Router), TypeScript, Cloudflare Pages & Workers Edge Runtime, Cloudflare D1 (SQLite), Cloudflare Workers AI, and Resend Email API.

---

## Current Capabilities (`v1.9.7`)

- **Brands & Reference Prefixes:** Energy Voice (`EV-`), E-FWD (`EFWD-`), Bunkered (`BUNK-`), and Scots Mag (`SM-`), with brand-specific podcast defaults.
- **Locations & Studio Presets:** Physical Location (OpenStreetMap lookup), Aberdeen Studio (Aberdeen Journals Office, Broad Street, Aberdeen), Dundee Studio (Meadowside Office, DC Thomson, Dundee), Fleet Street (DC Thomson Fleet Street Office, London), and Riverside/Zencastr.
- **Post-Event Asset Lifecycle & Archive:** Automatic 24-hour post-event transition to `Awaiting Assets`, auto-saving Frame.io review links (`Assets in Review` + `View Frame Assets` button), completion sign-off (`Event Complete`), and a full-history `Event Archive` view.
- **Production Calendar & Diary:** Interactive schedule calendar with accessible, colour-blind-safe Holiday and Travel diary entries and Workers AI natural-language intake.
- **Strict No-Emoji Policy & Security:** Enforced via GitHub Actions (`.github/workflows/block-emojis.yml`), Edge rate limiting (`lib/rate-limit.ts`), and RFC 9116 `security.txt`.

---

## Future Roadmap

- **HubSpot Outbound Status Sync:** Push booking approval status, Frame.io review URLs, and `Event Complete` milestones from commercial bookings back to linked HubSpot Deals.
- **Trello or Monday.com Integration (Either / Or):** Adopt either Trello or Monday.com as the single external production board integration (replacing the temporary `staffMasterUrl` link field).
- **Frame.io Webhook Auto-Completion:** Automatically mark `Assets in Review` bookings as `Event Complete` when approved in Frame.io.
