-- MYMUN Secretariat Management System — initial schema.
-- Goals:
--   1. Registry of departments, user roles, and source connections (Google Drive IDs).
--   2. Audit trails for sync runs, data issues, and administrative changes.
--   3. Snapshots so we can compare observed updates across time.
--   4. Gate attempts for distributed rate limiting.
-- RLS: the application performs server-side authorization with the service role.
-- RLS policies here deny direct client reads of sensitive tables by default.

create extension if not exists pgcrypto with schema public;
create extension if not exists citext with schema public;

-- ---------- Enums ----------
create type department_id as enum ('ACD','FIN','MKT','LOG','COM','CONF','PR','MED','SEC');
create type task_priority as enum ('Low','Normal','High','Critical');
create type task_status as enum ('Not started','In progress','Blocked','Complete');
create type sync_state as enum (
  'not_connected','pending_verification','syncing','healthy',
  'partially_synced','stale','access_denied','schema_mismatch','error'
);
create type source_adapter as enum ('google_sheets_xlsx','google_sheets_native');
create type app_role as enum ('sg','dsg','usg','head','viewer','admin');

-- ---------- Departments (registry) ----------
create table departments (
  id department_id primary key,
  name text not null,
  lead_role text not null,
  parent_id department_id references departments(id),
  contributes_to_rollup boolean not null default true,
  display_order smallint not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- Profiles & memberships ----------
-- profiles mirrors auth.users with application-specific metadata.
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email citext unique not null,
  display_name text,
  created_at timestamptz not null default now(),
  disabled_at timestamptz
);

create table memberships (
  user_id uuid not null references profiles(id) on delete cascade,
  department_id department_id not null references departments(id) on delete cascade,
  role app_role not null,
  created_at timestamptz not null default now(),
  primary key (user_id, department_id)
);

-- ---------- Source connections (one Drive workbook per department) ----------
create table source_connections (
  id uuid primary key default gen_random_uuid(),
  department_id department_id not null unique references departments(id) on delete cascade,
  drive_file_id text not null,
  adapter source_adapter not null,
  schema_version text not null default '1.0.0',
  state sync_state not null default 'not_connected',
  enabled boolean not null default false,
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index source_connections_file_unique on source_connections(drive_file_id);

-- ---------- Sync runs ----------
create table sync_runs (
  id uuid primary key default gen_random_uuid(),
  triggered_by text not null check (triggered_by in ('manual','scheduled','verification')),
  triggered_user_id uuid references profiles(id),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  summary jsonb not null default '{}'::jsonb
);

create table sync_source_results (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references sync_runs(id) on delete cascade,
  department_id department_id not null references departments(id),
  state sync_state not null,
  error_code text,
  error_message text,
  rows_scanned integer,
  rows_valid integer,
  rows_quarantined integer,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index sync_source_results_run_idx on sync_source_results(run_id);

-- ---------- Task snapshots ----------
-- Current state (one row per task_id per source).
create table task_current (
  source_department_id department_id not null references departments(id),
  task_id text not null,
  title text not null,
  owner text,
  start_date date,
  due_date date,
  priority task_priority,
  milestone boolean,
  status task_status,
  raw_progress smallint check (raw_progress between 0 and 100),
  dependency_ids text[] not null default '{}',
  evidence_url text,
  blocker_note text,
  last_updated date,
  completed_on date,
  source_row integer,
  updated_at timestamptz not null default now(),
  primary key (source_department_id, task_id)
);

-- Daily immutable snapshots.
create table task_snapshots (
  snapshot_date date not null,
  source_department_id department_id not null,
  task_id text not null,
  payload jsonb not null,
  primary key (snapshot_date, source_department_id, task_id)
);

-- ---------- Weekly reports ----------
create table weekly_report_current (
  source_department_id department_id not null references departments(id),
  week_of date not null,
  due_sunday date not null,
  submitted_on date,
  prepared_by text,
  achievements text,
  next_week_commitments text,
  blockers text,
  support_needed text,
  evidence_url text,
  state text,
  source_row integer,
  updated_at timestamptz not null default now(),
  primary key (source_department_id, week_of)
);

-- ---------- Data quality issues ----------
create table data_issues (
  id bigserial primary key,
  source_department_id department_id not null references departments(id),
  run_id uuid references sync_runs(id) on delete set null,
  kind text not null,
  task_id text,
  source_row integer,
  severity text not null check (severity in ('info','warning','error')),
  message text not null,
  created_at timestamptz not null default now()
);
create index data_issues_dept_idx on data_issues(source_department_id, created_at desc);

-- ---------- Evaluation settings ----------
create table evaluation_settings (
  id smallint primary key check (id = 1),
  version integer not null default 1,
  weights jsonb not null default
    '{"completion":25,"schedule":30,"deadline":20,"milestone":15,"reporting":10}'::jsonb,
  thresholds jsonb not null default
    '{"onTrackSchedule":0.9,"needsAttentionSchedule":0.7,"freshnessHours":24}'::jsonb,
  updated_by uuid references profiles(id),
  updated_at timestamptz not null default now()
);

create table evaluation_history (
  id bigserial primary key,
  version integer not null,
  weights jsonb not null,
  thresholds jsonb not null,
  changed_by uuid references profiles(id),
  changed_at timestamptz not null default now()
);

-- ---------- Audit events ----------
create table audit_events (
  id bigserial primary key,
  actor_user_id uuid references profiles(id),
  actor_role app_role,
  event text not null,
  target text,
  payload jsonb,
  created_at timestamptz not null default now()
);

-- ---------- Gate attempts (shared password rate limit) ----------
create table gate_attempts (
  id bigserial primary key,
  ip text not null,
  succeeded boolean not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index gate_attempts_ip_time on gate_attempts(ip, created_at desc);

-- ---------- Row Level Security ----------
-- All sensitive tables are RLS-enabled. The service_role key bypasses RLS; the
-- application only uses it in server routes. The anon key never reaches
-- authenticated users directly — the app issues its own session cookie.

alter table profiles              enable row level security;
alter table memberships           enable row level security;
alter table source_connections    enable row level security;
alter table sync_runs             enable row level security;
alter table sync_source_results   enable row level security;
alter table task_current          enable row level security;
alter table task_snapshots        enable row level security;
alter table weekly_report_current enable row level security;
alter table data_issues           enable row level security;
alter table evaluation_settings   enable row level security;
alter table evaluation_history    enable row level security;
alter table audit_events          enable row level security;
alter table gate_attempts         enable row level security;

-- No policies = deny-by-default for anon and authenticated roles.
-- Service role (used only server-side) bypasses RLS entirely.

-- Insert the default evaluation settings row (single-row table).
insert into evaluation_settings (id) values (1) on conflict do nothing;

-- Trigger: touch updated_at on source_connections.
create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger source_connections_updated_at
  before update on source_connections
  for each row execute function touch_updated_at();
