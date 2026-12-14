# DCT Booking Request — Architectural & Schema Contract

## 1. D1 Database Schema (`DB` binding)
Never rename or drop existing columns without a migration script.

### `users` Table
- `id` TEXT PRIMARY KEY
- `email` TEXT UNIQUE NOT NULL
- `name` TEXT NOT NULL
- `role` TEXT NOT NULL (`'ADMIN' | 'AV_STAFF' | 'BOOKING'`)
- `password_hash` TEXT NOT NULL
- `salt` TEXT NOT NULL
- `must_change_password` INTEGER NOT NULL DEFAULT 1
- `created_at` TEXT NOT NULL

### `bookings` Table
- `id` TEXT PRIMARY KEY
- `reference` TEXT UNIQUE NOT NULL
- `status` TEXT NOT NULL (`'Pending' | 'Approved' | 'Amended' | 'Postponed' | 'Awaiting Assets' | 'Assets in Review' | 'Event Complete' | 'Rejected'`)
- `classification` TEXT NOT NULL (`'Editorial' | 'Commercial'`)
- `requester_name` TEXT NOT NULL
- `requester_email` TEXT NOT NULL
- `brand` TEXT NOT NULL (`'Energy Voice' | 'E-FWD' | 'Bunkered' | 'Scots Mag'`)
- `efwd_format` TEXT
- `booking_type` TEXT NOT NULL
- `booking_details` TEXT NOT NULL
- `deliverables` TEXT
- `date` TEXT NOT NULL
- `end_date` TEXT
- `time_range` TEXT NOT NULL
- `location_mode` TEXT NOT NULL (`'Physical Location' | 'Aberdeen Studio' | 'Dundee Studio' | 'Fleet Street' | 'Riverside/Zencastr'`)
- `location_address` TEXT
- `photographer_required` INTEGER NOT NULL DEFAULT 0
- `additional_staff` TEXT
- `assigned_staff` TEXT
- `staff_master_url` TEXT
- `frameio_url` TEXT
- `frameio_approved` INTEGER NOT NULL DEFAULT 0
- `sharepoint_url` TEXT
- `meeting_transcript_url` TEXT
- `meeting_notes` TEXT
- `notes` TEXT
- `admin_notes` TEXT
- `created_by_email` TEXT
- `submitted_at` TEXT NOT NULL

## 2. Silent Bulk Import Rule
- `/api/bookings/bulk` and `/bulk-upload` are restricted strictly to `ADMIN` users.
- `/api/bookings/bulk` MUST NEVER import or call `lib/email.ts`.

## 3. Future Integration Roadmap
1. **HubSpot Outbound Status & Asset Sync (Priority):**
   - Link commercial bookings to HubSpot Deals (`hubspot_deal_id` / `hubspot_url`) and push production milestone updates (`Approved`, `Assets in Review` with Frame.io review link, and `Event Complete`) back to HubSpot Deal properties and timeline notes.
2. **Board / Task Management Integration (Trello OR Monday.com — Either/Or):**
   - Standardise external production board linking on either **Trello** or **Monday.com** (replacing the temporary `staffMasterUrl` placeholder with a single chosen board adapter to create/link cards or items and mirror shoot details).
3. **Frame.io Webhook Status Sync:**
   - Automatically transition `Assets in Review` bookings to `Event Complete` when a Frame.io review link is marked approved via webhook.
- Production review section updates (streamlined review workflow and deliverable sign-off)
- Automated email triggers for production review updates and status transitions
