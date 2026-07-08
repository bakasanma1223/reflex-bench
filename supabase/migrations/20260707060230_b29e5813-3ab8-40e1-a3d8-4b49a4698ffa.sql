CREATE TABLE public.anon_rate_limits (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  ip_hash text NOT NULL,
  action text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT ALL ON public.anon_rate_limits TO service_role;

ALTER TABLE public.anon_rate_limits ENABLE ROW LEVEL SECURITY;

-- No policies for anon/authenticated — only service_role (via supabaseAdmin) touches this table.

CREATE INDEX anon_rate_limits_lookup
  ON public.anon_rate_limits (ip_hash, action, created_at DESC);