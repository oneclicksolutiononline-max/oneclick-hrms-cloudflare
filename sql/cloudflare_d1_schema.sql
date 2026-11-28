-- Cloudflare D1 Schema for RCL ERP – HR module (SQLite)
-- Creates all hr_* tables natively in Cloudflare D1

CREATE TABLE IF NOT EXISTS hr_people (
  site TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'user',
  first_seen TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (site, email)
);

CREATE TABLE IF NOT EXISTS hr_sessions (
  id_hash TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL,
  info TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hr_tickets (
  jti TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hr_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  site TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  detail TEXT
);

CREATE TABLE IF NOT EXISTS hr_departments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_designations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_employees (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'staff',
  gender TEXT NOT NULL DEFAULT '',
  dob TEXT,
  mobile TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  site TEXT NOT NULL,
  department_id TEXT,
  designation_id TEXT,
  reports_to TEXT,
  joined_on TEXT,
  left_on TEXT,
  left_reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'incomplete',
  email_verified_at TEXT,
  portal_email TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_employment (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  site TEXT NOT NULL,
  department_id TEXT,
  designation_id TEXT,
  reports_to TEXT,
  valid_from TEXT NOT NULL,
  valid_to TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_numbers (
  kind TEXT PRIMARY KEY,
  next_no INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS hr_employee_docs (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  number TEXT NOT NULL DEFAULT '',
  issued_on TEXT,
  expires_on TEXT,
  path TEXT NOT NULL DEFAULT '',
  mime TEXT NOT NULL DEFAULT '',
  bytes INTEGER NOT NULL DEFAULT 0,
  verified_at TEXT,
  verified_by TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_places (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'point',
  lat REAL NOT NULL DEFAULT 0,
  lng REAL NOT NULL DEFAULT 0,
  radius_meters REAL NOT NULL DEFAULT 100,
  polygon_json TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  removed_at TEXT,
  valid_from TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_place_people (
  id TEXT PRIMARY KEY,
  place_id TEXT NOT NULL,
  employee_id TEXT NOT NULL,
  valid_from TEXT,
  valid_to TEXT,
  can_in INTEGER NOT NULL DEFAULT 1,
  can_out INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS hr_devices (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  hw_hash TEXT NOT NULL DEFAULT '',
  key_hash TEXT NOT NULL DEFAULT '',
  key2_hash TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'approved',
  model TEXT NOT NULL DEFAULT '',
  os_version TEXT NOT NULL DEFAULT '',
  approved_by TEXT NOT NULL DEFAULT '',
  approved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_punches (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  site TEXT NOT NULL,
  punch_time TEXT NOT NULL,
  punch_type TEXT NOT NULL,
  lat REAL,
  lng REAL,
  accuracy REAL,
  place_id TEXT,
  selfie_path TEXT,
  status TEXT NOT NULL DEFAULT 'valid',
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_setup (
  site TEXT PRIMARY KEY,
  rules TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_shifts (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  name TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_holidays (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  day TEXT NOT NULL,
  name TEXT NOT NULL,
  optional INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS hr_requests (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  site TEXT NOT NULL,
  kind TEXT NOT NULL,
  day TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending',
  decided_by TEXT,
  decided_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_compulsory_docs (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  doc_kind TEXT NOT NULL,
  compulsory INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS hr_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS hr_banks (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  account_no TEXT NOT NULL,
  ifsc TEXT NOT NULL,
  bank_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_leave_policies (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  name TEXT NOT NULL,
  rules TEXT NOT NULL DEFAULT '{}',
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS hr_leave_balances (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  year INTEGER NOT NULL,
  paid_leave REAL NOT NULL DEFAULT 0,
  comp_off REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_leave_requests (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  site TEXT NOT NULL,
  from_date TEXT NOT NULL,
  to_date TEXT NOT NULL,
  days REAL NOT NULL DEFAULT 1,
  bucket TEXT NOT NULL DEFAULT 'paid',
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  decided_by TEXT,
  decided_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_faces (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  descriptors TEXT NOT NULL DEFAULT '[]',
  photos TEXT NOT NULL DEFAULT '[]',
  device_id TEXT,
  model TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  enrolled_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_face_tries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id TEXT NOT NULL,
  site TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  match_pct REAL NOT NULL DEFAULT 0,
  ok INTEGER NOT NULL DEFAULT 0,
  note TEXT
);

CREATE TABLE IF NOT EXISTS hr_face_consents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id TEXT NOT NULL,
  version TEXT NOT NULL,
  given_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_months (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  month TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  verified_by TEXT,
  verified_at TEXT,
  approved_by TEXT,
  approved_at TEXT
);

CREATE TABLE IF NOT EXISTS hr_salaries (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  ctc REAL NOT NULL DEFAULT 0,
  basic REAL NOT NULL DEFAULT 0,
  hra REAL NOT NULL DEFAULT 0,
  special REAL NOT NULL DEFAULT 0,
  valid_from TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS hr_payroll_settings (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  settings TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_payroll_runs (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  month TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  summary TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_payslips (
  id TEXT PRIMARY KEY,
  payroll_run_id TEXT NOT NULL,
  employee_id TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_rulebook (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  kind TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  valid_from TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_asks (
  id TEXT PRIMARY KEY,
  employee_id TEXT,
  site TEXT NOT NULL,
  kind TEXT NOT NULL,
  day TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  stage TEXT NOT NULL DEFAULT '1',
  steps TEXT NOT NULL DEFAULT '[]',
  body TEXT NOT NULL DEFAULT '{}',
  asked_by TEXT NOT NULL DEFAULT '',
  asked_at TEXT NOT NULL DEFAULT (datetime('now')),
  decided_at TEXT
);

CREATE TABLE IF NOT EXISTS hr_leave_credits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id TEXT NOT NULL,
  site TEXT NOT NULL,
  day TEXT NOT NULL,
  bucket TEXT NOT NULL DEFAULT 'paid',
  days REAL NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'hr',
  reason TEXT NOT NULL DEFAULT '',
  ask_id TEXT,
  entered_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_admin_powers (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  powers TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_holds (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  held_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_reporting (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  manager_id TEXT NOT NULL,
  valid_from TEXT NOT NULL,
  valid_to TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_insurance (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  policy_no TEXT NOT NULL,
  insurer TEXT NOT NULL,
  valid_until TEXT NOT NULL,
  verified_at TEXT,
  verified_by TEXT
);

CREATE TABLE IF NOT EXISTS hr_company_policies (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '1.0',
  published_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_docrule (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS hr_messages (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'email',
  template TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'queued',
  sent_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_ai_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  by TEXT NOT NULL DEFAULT '',
  site TEXT NOT NULL DEFAULT '',
  purpose TEXT NOT NULL,
  provider TEXT,
  model TEXT,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0,
  ms INTEGER NOT NULL DEFAULT 0,
  ok INTEGER NOT NULL DEFAULT 1,
  error TEXT
);

CREATE TABLE IF NOT EXISTS hr_tracks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id TEXT NOT NULL,
  site TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  lat REAL,
  lng REAL,
  accuracy REAL
);

CREATE TABLE IF NOT EXISTS hr_flows (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  flow_type TEXT NOT NULL,
  steps TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hr_approvers (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  step_name TEXT NOT NULL,
  user_email TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
