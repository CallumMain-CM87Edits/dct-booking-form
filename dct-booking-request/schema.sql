CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('ADMIN', 'AV_STAFF', 'BOOKING')),
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  must_reset_password INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bookings (
  reference TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'Pending',
  company_name TEXT,
  classification TEXT NOT NULL,
  brand TEXT NOT NULL,
  booking_type TEXT NOT NULL,
  date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  time_range TEXT NOT NULL,
  booking_details TEXT NOT NULL,
  requester_name TEXT NOT NULL,
  requester_email TEXT NOT NULL,
  created_by_email TEXT,
  location_mode TEXT NOT NULL,
  location_address TEXT,
  photographer_required INTEGER NOT NULL DEFAULT 0,
  additional_staff TEXT NOT NULL DEFAULT '[]',
  assigned_staff TEXT NOT NULL DEFAULT '[]',
  frameio_url TEXT,
  sharepoint_url TEXT,
  notes TEXT,
  admin_notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS diary_events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('Holiday', 'Travel')),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  notes TEXT,
  owner_id TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  owner_email TEXT NOT NULL,
  created_at TEXT NOT NULL
);


CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  company_name TEXT UNIQUE NOT NULL,
  logo_url TEXT,
  website_url TEXT,
  sharepoint_url TEXT,
  ai_blurb TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
