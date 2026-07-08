
REVOKE ALL ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.enforce_score_rate_limit() FROM PUBLIC, anon, authenticated;
