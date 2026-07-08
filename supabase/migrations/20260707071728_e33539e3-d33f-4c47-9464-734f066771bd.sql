ALTER TABLE public.scores DROP CONSTRAINT IF EXISTS scores_within_bounds;
ALTER TABLE public.scores ADD CONSTRAINT scores_within_bounds CHECK (
  (test_id = 'reaction-time' AND score BETWEEN 80 AND 3000) OR
  (test_id = 'aim-trainer' AND score BETWEEN 100 AND 5000) OR
  (test_id = 'sequence-memory' AND score BETWEEN 1 AND 60) OR
  (test_id = 'number-memory' AND score BETWEEN 1 AND 50) OR
  (test_id = 'verbal-memory' AND score BETWEEN 1 AND 500) OR
  (test_id = 'chimp-test' AND score BETWEEN 1 AND 30) OR
  (test_id = 'visual-memory' AND score BETWEEN 1 AND 60) OR
  (test_id = 'typing-test' AND score BETWEEN 1 AND 250) OR
  (test_id = 'click-speed' AND score BETWEEN 1 AND 20) OR
  (test_id = 'stroop-test' AND score BETWEEN 200 AND 3000) OR
  (test_id = 'go-no-go' AND score BETWEEN 0 AND 100) OR
  (test_id = 'n-back' AND score BETWEEN 0 AND 100) OR
  (test_id = 'math-reflex' AND score BETWEEN 1 AND 100) OR
  (test_id = 'flanker-test' AND score BETWEEN 200 AND 3000) OR
  (test_id = 'audio-reaction-time' AND score BETWEEN 60 AND 3000)
);