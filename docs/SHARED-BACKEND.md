# Shared Supabase backend

User-approved project: `aura-tides` (`yvldkceoeenwzxmvakuq`). Date Loom and Aura Tides share compute, database/storage/API quotas and the Supabase Auth tenant. This avoids creating a third project, but is not infrastructure-level isolation. Project administrators and service-role credentials can access both applications.

## Isolation boundaries

- Date Loom objects live in a separate `dateloom` schema; no existing `public.aura_*` table is altered.
- The first migration creates only private foundation tables, indexes and grants within that schema.
- The `anon` and `authenticated` roles have no schema usage or table privileges, and all three tables have RLS enabled with no browser policies. No public guest access is enabled by this migration.
- No changes to project name, plan, Auth settings, existing API keys, storage buckets or existing Edge Functions.
- Do not expose the schema through PostgREST or ship service-role credentials to a client. Future server APIs must validate owner identity and scope every operation to that owner.
- A distinct publishable key alone does not isolate apps within one project. Signup, email templates, redirects and identity settings are shared and require care before changes.

## Still required

The tables are a private persistence foundation only. Availability publication, transactional locking/conflict enforcement, authenticated owner API, guest API, rate limiting, idempotent retries, frontend connectivity and deployed integration tests remain unfinished. Direct privileged inserts are not a safe reservation API. Booking drafts in the current UI remain local and unpublished.

Apply the checked-in migration through the project management connection. Never reuse or rename an existing Aura Tides migration. Store future deployment secrets only in managed secret storage or ignored local environment files.

## Applied verification (2026-12-10)

`dateloom_private_foundation` was applied successfully through the connected project management API. A live metadata query confirmed all three Date Loom tables exist with RLS enabled; `anon` and `authenticated` have neither schema usage nor SELECT/INSERT/UPDATE/DELETE privileges; `service_role` has table access. The four existing `public.aura_*` tables remain present with RLS enabled. This is a metadata/access-grant check, not an end-to-end booking test or a full regression test of Aura Tides.
