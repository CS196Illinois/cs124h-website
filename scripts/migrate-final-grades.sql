-- Run in Supabase SQL editor before deploying final grades.
-- Safe to run more than once.
-- One S/U final grade per student per term, entered by their PM or course
-- staff on the dashboard's Final Grades page. Only the server (secret key)
-- reads or writes it, so RLS stays on with no policies.

-- Production
CREATE TABLE IF NOT EXISTS final_grades (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  net_id      text NOT NULL,
  term        text NOT NULL,
  grade       text NOT NULL CHECK (grade IN ('S', 'U')),
  updated_by  text NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (net_id, term)
);
ALTER TABLE final_grades ENABLE ROW LEVEL SECURITY;

-- Test twin (for the automated test suite)
CREATE TABLE IF NOT EXISTS test_final_grades (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  net_id      text NOT NULL,
  term        text NOT NULL,
  grade       text NOT NULL CHECK (grade IN ('S', 'U')),
  updated_by  text NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (net_id, term)
);
ALTER TABLE test_final_grades DISABLE ROW LEVEL SECURITY;
