-- Walkthroughs written on the site by PMs, plus a topic on every resource.
-- Run once in the Supabase SQL editor (production). The site works before
-- this runs: Resources just shows no walkthroughs and files every resource
-- under "Other".

CREATE TABLE IF NOT EXISTS walkthroughs (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug           text NOT NULL UNIQUE,
  title          text NOT NULL,
  summary        text NOT NULL DEFAULT '',
  topic          text NOT NULL DEFAULT 'other',
  body           text NOT NULL DEFAULT '',
  video_url      text,
  author_net_id  text NOT NULL,
  -- draft: only the author, reviewers, and the author's group can open it.
  -- submitted: waiting for a course lead or head PM. published: public.
  status         text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'published')),
  review_note    text,
  reviewed_by    text,
  published_at   timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS walkthroughs_status ON walkthroughs (status);
ALTER TABLE walkthroughs ENABLE ROW LEVEL SECURITY;

-- Topics for the existing lecture videos and blog posts (lib/resourceTopics.js).
ALTER TABLE resources ADD COLUMN IF NOT EXISTS topic text;
UPDATE resources SET topic = 'ai' WHERE topic IS NULL AND (
  title ILIKE '%BERTopic%' OR title ILIKE '%Backpropagation%' OR title ILIKE '%Retrieval%Augmented%'
  OR title ILIKE '%Reinforcement Learning%' OR title ILIKE '%TinyML%' OR title ILIKE '%Vision Transformer%'
  OR title ILIKE '%Keras%' OR title ILIKE '%Language Model%' OR title ILIKE '%Chatbot%');
UPDATE resources SET topic = 'web' WHERE topic IS NULL AND title ILIKE '%Three.js%';
UPDATE resources SET topic = 'backend' WHERE topic IS NULL AND title ILIKE '%Scrap%';
UPDATE resources SET topic = 'setup' WHERE topic IS NULL AND title ILIKE '%Golang%';
UPDATE resources SET topic = 'cs' WHERE topic IS NULL AND (title ILIKE '%Time 101%' OR title ILIKE '%Cryptography%');

-- Test copies (same project), for the automated tests.
CREATE TABLE IF NOT EXISTS test_walkthroughs (LIKE walkthroughs INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES);
ALTER TABLE test_walkthroughs DISABLE ROW LEVEL SECURITY;
ALTER TABLE test_resources ADD COLUMN IF NOT EXISTS topic text;
