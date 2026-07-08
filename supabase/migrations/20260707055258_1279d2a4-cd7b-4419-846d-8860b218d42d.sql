-- Rate limit for feedback: same user_id within 2s
CREATE OR REPLACE FUNCTION public.enforce_feedback_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.feedback
    WHERE user_id = NEW.user_id
      AND created_at > now() - interval '2 seconds'
  ) THEN
    RAISE EXCEPTION 'Feedback submissions are rate limited. Please wait a moment before trying again.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS feedback_rate_limit ON public.feedback;
CREATE TRIGGER feedback_rate_limit
  BEFORE INSERT ON public.feedback
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_feedback_rate_limit();

-- Rate limit for events: same user_id + event_type + test_id within 2s
CREATE OR REPLACE FUNCTION public.enforce_events_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.events
    WHERE user_id = NEW.user_id
      AND event_type = NEW.event_type
      AND test_id = NEW.test_id
      AND created_at > now() - interval '2 seconds'
  ) THEN
    RAISE EXCEPTION 'Event submissions are rate limited. Please wait a moment before trying again.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS events_rate_limit ON public.events;
CREATE TRIGGER events_rate_limit
  BEFORE INSERT ON public.events
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_events_rate_limit();