-- Supabase grants everything on public tables to anon and authenticated. Row level security does not cover TRUNCATE,
-- nor hanging a trigger or a foreign key on a table, so those three go, for the tables there are and the ones to come.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, trigger, references on tables from anon, authenticated;
