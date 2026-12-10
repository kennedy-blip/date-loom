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


## Transactional gateway increment

Migrations `202612100002_dateloom_gateway.sql` and `202612100003_dateloom_admission.sql` are now applied. They add service-only functions `public.dateloom_gateway` and `public.dateloom_admit`, plus the private RLS-protected `dateloom.request_buckets` table. Live metadata verifies both functions are security-invoker, deny execution to browser roles and allow service-role execution. They do not change any Aura functions/tables or shared Auth settings. The gateway intentionally trusts only its privileged server caller for verified identity and validated working-hours computations; it is not a browser-callable RPC.

The JavaScript service, HTTP transport and server entry are checked in and tested against embedded PostgreSQL, but at that checkpoint the Edge Function had not been deployed and the frontend remained local-only (see latest status below). No service-role key was retrieved, put in browser code, or stored in this repository. Multi-connection database and deployed HTTP acceptance are still required.


## Latest deployment status (2026-12-10)

The `dateloom-booking` Edge Function is now deployed (version 3) in the approved shared project. Its server-only bundle uses managed Supabase environment keys; no keys were retrieved or checked in. The initial remote-source-import deployment failed to boot and was replaced by a self-contained JS bundle. Anonymous deployed checks then verified method rejection, CORS, owner authentication requirement, JSON validation and missing-page admission. The oversized-body check timed out; cancellation handling was corrected, and all seven deployed checks passed in run `48464496413` (8 seconds total job duration). A regression test now covers streams whose cancellation promises never settle. This is not a full booking success test. The owner sign-in/publication UI, public guest route, calendar reconciliation and real multi-connection reservation acceptance remain unfinished. The in-app guest submit button remains disabled, and the tagged APK is unchanged.

Current local validation: 184 Node tests, 12 Python unittest methods, DOM integration, production web build and server bundle build pass. The deployed smoke checks cover anonymous boundary behaviour only, not successful authenticated booking or full device acceptance.
