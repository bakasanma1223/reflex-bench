CREATE POLICY "Users can read their own events"
  ON public.events
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);