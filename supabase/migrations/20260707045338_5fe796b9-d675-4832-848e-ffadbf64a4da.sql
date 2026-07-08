
-- 1. admin_users table (service-role only, no anon/authenticated access)
CREATE TABLE public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_users TO service_role;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
-- No policies for anon/authenticated => no read/write access.
-- authenticated users still need to reference it inside SECURITY DEFINER function.

-- Security definer helper so RLS policies don't hit admin_users directly
-- (admin_users has no policies for authenticated users, so a direct
-- subquery would return zero rows).
CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = _user_id)
$$;

-- 2. Lock down feedback + events SELECT to admins only
DROP POLICY IF EXISTS "Feedback readable by everyone" ON public.feedback;
DROP POLICY IF EXISTS "Events readable by everyone" ON public.events;

CREATE POLICY "Admins can read feedback"
  ON public.feedback FOR SELECT
  TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE POLICY "Admins can read events"
  ON public.events FOR SELECT
  TO authenticated
  USING (public.is_admin(auth.uid()));

-- 3. Score bounds — one CHECK constraint per test_id via CASE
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
      ELSE false
    END
  );

-- 4. Rate limit: same user_id + test_id within 3 seconds is rejected
CREATE OR REPLACE FUNCTION public.enforce_score_rate_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.scores
    WHERE user_id = NEW.user_id
      AND test_id = NEW.test_id
      AND created_at > now() - interval '3 seconds'
  ) THEN
    RAISE EXCEPTION 'Score submissions are rate limited. Please wait a moment before trying again.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS scores_rate_limit ON public.scores;
CREATE TRIGGER scores_rate_limit
  BEFORE INSERT ON public.scores
  FOR EACH ROW EXECUTE FUNCTION public.enforce_score_rate_limit();
