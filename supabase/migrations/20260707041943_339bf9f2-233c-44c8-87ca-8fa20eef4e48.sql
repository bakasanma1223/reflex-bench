
CREATE TABLE public.feedback (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  test_id text NOT NULL,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.feedback TO anon, authenticated;
GRANT ALL ON public.feedback TO service_role;
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Feedback readable by everyone" ON public.feedback FOR SELECT USING (true);
CREATE POLICY "Anyone can submit feedback" ON public.feedback FOR INSERT WITH CHECK (
  user_id IS NULL OR user_id = auth.uid()
);

CREATE TABLE public.events (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  test_id text NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('test_started','test_completed','test_abandoned')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.events TO anon, authenticated;
GRANT ALL ON public.events TO service_role;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Events readable by everyone" ON public.events FOR SELECT USING (true);
CREATE POLICY "Anyone can log events" ON public.events FOR INSERT WITH CHECK (
  user_id IS NULL OR user_id = auth.uid()
);

CREATE INDEX events_test_id_type_idx ON public.events (test_id, event_type);
CREATE INDEX feedback_test_id_created_idx ON public.feedback (test_id, created_at DESC);
