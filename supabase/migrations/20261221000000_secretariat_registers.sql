-- Secretariat leadership registers (brief §4.4). Each row is scoped to SEC.

create table decision_register (
  id bigserial primary key,
  decision_id text not null,
  decision_date date,
  decision text,
  owner text,
  outcome text,
  status text,
  next_review date,
  linked_task_id text,
  evidence_url text,
  source_row integer,
  updated_at timestamptz not null default now(),
  unique (decision_id)
);

create table risk_register (
  id bigserial primary key,
  risk_id text not null,
  risk text,
  department text,
  owner text,
  likelihood text,
  impact text,
  mitigation text,
  review_due date,
  status text,
  linked_task_id text,
  source_row integer,
  updated_at timestamptz not null default now(),
  unique (risk_id)
);

create table approval_tracker (
  id bigserial primary key,
  approval_id text not null,
  document text,
  approving_party text,
  owner text,
  target_date date,
  submitted_on date,
  approved_on date,
  status text,
  next_action text,
  evidence_url text,
  linked_task_id text,
  source_row integer,
  updated_at timestamptz not null default now(),
  unique (approval_id)
);

create table meeting_actions (
  id bigserial primary key,
  action_id text not null,
  meeting_date date,
  action text,
  owner text,
  due_date date,
  status text,
  linked_task_id text,
  minutes_url text,
  notes text,
  source_row integer,
  updated_at timestamptz not null default now(),
  unique (action_id)
);

alter table decision_register enable row level security;
alter table risk_register     enable row level security;
alter table approval_tracker  enable row level security;
alter table meeting_actions   enable row level security;

grant all on decision_register, risk_register, approval_tracker, meeting_actions to service_role;
grant usage, select on sequence decision_register_id_seq, risk_register_id_seq, approval_tracker_id_seq, meeting_actions_id_seq to service_role;

create table briefings (
  id uuid primary key default gen_random_uuid(),
  week_of date not null unique,
  as_of_date date not null,
  generated_at timestamptz not null default now(),
  source_coverage jsonb not null default '{}'::jsonb,
  conference_schedule_attainment real,
  totals jsonb not null default '{}'::jsonb,
  departments jsonb not null default '[]'::jsonb,
  evidence jsonb not null default '[]'::jsonb,
  caveats jsonb not null default '[]'::jsonb,
  ai_narrative text,
  ai_provider text,
  ai_model text
);
alter table briefings enable row level security;
grant all on briefings to service_role;
