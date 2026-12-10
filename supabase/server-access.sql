-- Let the server (api/pay.js, using the Supabase secret key) read and update the app's tables.
-- Newer Supabase projects don't grant this automatically.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
