-- Run in Supabase SQL editor before deploying the U-grade percent.
-- Safe to run more than once.
-- A U must come with the student's percent grade, under 70. An S has none.

-- Production
ALTER TABLE final_grades ADD COLUMN IF NOT EXISTS percent numeric(5, 2);
ALTER TABLE final_grades DROP CONSTRAINT IF EXISTS final_grades_percent_check;
ALTER TABLE final_grades ADD CONSTRAINT final_grades_percent_check CHECK (
  (grade = 'U' AND percent IS NOT NULL AND percent >= 0 AND percent < 70)
  OR (grade = 'S' AND percent IS NULL)
);

-- Test twin (for the automated test suite)
ALTER TABLE test_final_grades ADD COLUMN IF NOT EXISTS percent numeric(5, 2);
ALTER TABLE test_final_grades DROP CONSTRAINT IF EXISTS test_final_grades_percent_check;
ALTER TABLE test_final_grades ADD CONSTRAINT test_final_grades_percent_check CHECK (
  (grade = 'U' AND percent IS NOT NULL AND percent >= 0 AND percent < 70)
  OR (grade = 'S' AND percent IS NULL)
);
