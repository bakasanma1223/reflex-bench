CREATE OR REPLACE FUNCTION public.get_user_cognitive_percentiles(_user_id uuid)
RETURNS TABLE(test_id text, percentile numeric, sample_size integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH test_dir AS (
    SELECT s.test_id, bool_or(s.higher_is_better) AS higher_is_better
    FROM public.scores s
    WHERE s.user_id IS NOT NULL
    GROUP BY s.test_id
  ),
  user_bests AS (
    SELECT
      s.test_id,
      s.user_id,
      td.higher_is_better,
      CASE WHEN td.higher_is_better THEN MAX(s.score) ELSE MIN(s.score) END AS best
    FROM public.scores s
    JOIN test_dir td USING (test_id)
    WHERE s.user_id IS NOT NULL
    GROUP BY s.test_id, s.user_id, td.higher_is_better
  ),
  ranked AS (
    SELECT
      ub.test_id,
      ub.user_id,
      ub.higher_is_better,
      PERCENT_RANK() OVER (PARTITION BY ub.test_id ORDER BY ub.best) AS pr_asc,
      COUNT(*) OVER (PARTITION BY ub.test_id) AS n
    FROM user_bests ub
  )
  SELECT
    r.test_id,
    CASE
      WHEN r.n <= 1 THEN 0.5::numeric
      WHEN r.higher_is_better THEN r.pr_asc::numeric
      ELSE (1::numeric - r.pr_asc::numeric)
    END AS percentile,
    r.n::integer AS sample_size
  FROM ranked r
  WHERE r.user_id = _user_id;
$$;

REVOKE ALL ON FUNCTION public.get_user_cognitive_percentiles(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_user_cognitive_percentiles(uuid) TO authenticated, service_role;