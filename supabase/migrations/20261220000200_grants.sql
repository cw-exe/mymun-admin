-- Grant privileges to Supabase service roles.
--
-- RLS is already enabled on each table in migration 20261220000000_init.sql,
-- so authenticated / anon are still denied by default (no policies = deny).
-- service_role bypasses RLS but still needs table-level grants to read/write.
--
-- Supabase normally sets these grants via the default public-schema template,
-- but new projects on recent plans ship with tighter defaults, so we restate
-- them explicitly here. Safe to re-run.

grant usage on schema public to anon, authenticated, service_role;

grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all routines  in schema public to service_role;

-- Future tables created in the public schema should inherit the same grants.
alter default privileges in schema public
  grant all on tables to service_role;
alter default privileges in schema public
  grant all on sequences to service_role;
alter default privileges in schema public
  grant all on routines to service_role;
