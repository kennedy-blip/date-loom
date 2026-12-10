-- Additive Date Loom namespace in the shared Aura Tides project.
-- No Aura objects, project settings, auth settings or existing grants are changed.
create schema dateloom;
revoke all on schema dateloom from public, anon, authenticated;
grant usage on schema dateloom to service_role;

create table dateloom.pages (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id),
 slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,47}$'),
 config jsonb not null check (jsonb_typeof(config) = 'object'),
 published boolean not null default false,
 revision bigint not null default 1 check (revision > 0),
 busy_updated_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index dateloom_pages_owner on dateloom.pages(owner_id);

-- Only free/busy intervals belong here: no private event titles or descriptions.
create table dateloom.busy_intervals (
 id uuid primary key default gen_random_uuid(),
 page_id uuid not null references dateloom.pages(id) on delete cascade,
 starts_at timestamptz not null,
 ends_at timestamptz not null,
 check (ends_at > starts_at)
);
create index dateloom_busy_page_start on dateloom.busy_intervals(page_id, starts_at);

create table dateloom.bookings (
 id uuid primary key default gen_random_uuid(),
 page_id uuid not null references dateloom.pages(id),
 request_id text not null check (request_id ~ '^[a-zA-Z0-9_-]{16,80}$'),
 type_id text not null,
 starts_at timestamptz not null,
 ends_at timestamptz not null,
 blocked_start timestamptz not null,
 blocked_end timestamptz not null,
 guest_name text not null check (length(guest_name) between 1 and 100),
 guest_email text not null check (length(guest_email) between 3 and 254),
 answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
 status text not null default 'pending' check (status in ('pending', 'confirmed', 'declined', 'cancelled')),
 meeting_url text,
 created_at timestamptz not null default now(),
 unique(page_id, request_id),
 check (ends_at > starts_at and blocked_start <= starts_at and blocked_end >= ends_at)
);
create index dateloom_bookings_page_start on dateloom.bookings(page_id, blocked_start) where status in ('pending','confirmed');

-- Deny all browser roles until an authenticated, validated API is implemented.
-- service_role is privileged and must NEVER be sent to the browser.
alter table dateloom.pages enable row level security;
alter table dateloom.busy_intervals enable row level security;
alter table dateloom.bookings enable row level security;
revoke all on all tables in schema dateloom from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema dateloom to service_role;
