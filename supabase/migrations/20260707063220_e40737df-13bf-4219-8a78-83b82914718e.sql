ALTER TABLE public.scores DROP CONSTRAINT IF EXISTS scores_within_bounds;

ALTER TABLE public.scores
  ADD CONSTRAINT scores_within_bounds CHECK (
    CASE test_id
      WHEN 'reaction-time'    THEN score BETWEEN 80  AND 3000
      WHEN 'aim-trainer'      THEN score BETWEEN 100 AND 5000
      WHEN 'sequence-memory'  THEN score BETWEEN 1   AND 60
      WHEN 'number-memory'    THEN score BETWEEN 1   AND 50
      WHEN 'verbal-memory'    THEN score BETWEEN 1   AND 500
      WHEN 'chimp-test'       THEN score BETWEEN 1   AND 30
      WHEN 'visual-memory'    THEN score BETWEEN 1   AND 60
      WHEN 'typing-test'      THEN score BETWEEN 1   AND 250
      WHEN 'click-speed'      THEN score BETWEEN 1   AND 20
      WHEN 'stroop-test'      THEN score BETWEEN 200 AND 3000
      WHEN 'go-no-go'         THEN score BETWEEN 0   AND 100
      WHEN 'n-back'           THEN score BETWEEN 0   AND 100
      ELSE false
    END
  );

ALTER TABLE public.scores
  ADD COLUMN IF NOT EXISTS n_level smallint
    CHECK (n_level IS NULL OR (n_level BETWEEN 1 AND 12));