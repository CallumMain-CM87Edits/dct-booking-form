# DCT Media Production Booking Request

A responsive, production-ready booking request web app designed for DCT media operations (Energy Voice and E-FWD). Built using Next.js 15, TypeScript, and CSS Modules (no Tailwind) with a Pantone 2027 Aqua Splash palette.

## Project Structure
- `app/`: Next.js 15 App router, root layout, and Edge API route (`/api/bookings`).
- `components/`: UI components including the booking form, address search, and success card.
- `types/`: Zod validation schemas and TypeScript definitions.
- `lib/`: Utilities and integration adapters (SharePoint, Trello, Graph, Supabase).

## Development
```bash
npm install
npm run dev
```

## Cloudflare Deployment
- Preset: Next.js
- Build Command: `npx @cloudflare/next-on-pages@1`
- Output Directory: `.vercel/output/static`
- Compatibility Flags: `nodejs_compat`
- Environment Variables: `NODE_VERSION=20`
