-- ============================================================
-- VERTICAM - TESTE A/B QUIZ x LANDING PAGE
--   funnel em funnel_events e sale_attributions; admin_metrics ganha p_funnel e o comparativo
-- ============================================================

ALTER TABLE public.funnel_events ADD COLUMN IF NOT EXISTS funnel TEXT NOT NULL DEFAULT 'quiz';
ALTER TABLE public.sale_attributions ADD COLUMN IF NOT EXISTS funnel TEXT;
CREATE INDEX IF NOT EXISTS idx_funnel_events_funnel_time ON public.funnel_events (funnel, occurred_at);

DROP FUNCTION IF EXISTS public.admin_metrics(TIMESTAMPTZ, TIMESTAMPTZ, TEXT);

-- Relatório do painel. p_group: channel | campaign | adset | ad; p_funnel: quiz | lp | NULL (todos)
CREATE OR REPLACE FUNCTION public.admin_metrics(p_from TIMESTAMPTZ, p_to TIMESTAMPTZ, p_group TEXT DEFAULT 'channel', p_funnel TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  lvl INT := CASE p_group WHEN 'ad' THEN 4 WHEN 'adset' THEN 3 WHEN 'campaign' THEN 2 ELSE 1 END;
  result JSONB;
BEGIN
  WITH ev AS (
    SELECT
      public.vc_channel(e.source, e.medium) AS channel,
      CASE WHEN lvl >= 2 THEN coalesce(e.campaign, '') ELSE '' END AS campaign,
      CASE WHEN lvl >= 3 THEN coalesce(e.adset, '') ELSE '' END AS adset,
      CASE WHEN lvl >= 4 THEN coalesce(e.ad, '') ELSE '' END AS ad,
      e.visitor_id,
      e.event
    FROM public.funnel_events e
    WHERE e.occurred_at >= p_from AND e.occurred_at < p_to
      AND (p_funnel IS NULL OR coalesce(e.funnel, 'quiz') = p_funnel)
  ),
  funnel AS (
    SELECT channel, campaign, adset, ad,
      count(DISTINCT visitor_id) FILTER (WHERE event = 'visit') AS visitors,
      count(DISTINCT visitor_id) FILTER (WHERE event = 'quiz_start') AS quiz_starts,
      count(DISTINCT visitor_id) FILTER (WHERE event = 'offer_view') AS offer_views,
      count(DISTINCT visitor_id) FILTER (WHERE event = 'checkout_start') AS checkouts
    FROM ev
    GROUP BY 1, 2, 3, 4
  ),
  rev AS (
    SELECT
      r.*,
      coalesce(a_sub.source, a_cus.source) AS a_source,
      coalesce(a_sub.medium, a_cus.medium) AS a_medium,
      coalesce(a_sub.campaign, a_cus.campaign) AS a_campaign,
      coalesce(a_sub.adset, a_cus.adset) AS a_adset,
      coalesce(a_sub.ad, a_cus.ad) AS a_ad,
      coalesce(a_sub.funnel, a_cus.funnel, 'quiz') AS a_funnel
    FROM public.revenue_events r
    LEFT JOIN LATERAL (
      SELECT * FROM public.sale_attributions s
      WHERE r.stripe_subscription_id IS NOT NULL AND s.stripe_subscription_id = r.stripe_subscription_id
      ORDER BY s.created_at LIMIT 1
    ) a_sub ON true
    LEFT JOIN LATERAL (
      SELECT * FROM public.sale_attributions s
      WHERE r.stripe_customer_id IS NOT NULL AND s.stripe_customer_id = r.stripe_customer_id
      ORDER BY s.created_at LIMIT 1
    ) a_cus ON true
    WHERE r.occurred_at >= p_from AND r.occurred_at < p_to
  ),
  rev_f AS (
    SELECT * FROM rev WHERE p_funnel IS NULL OR a_funnel = p_funnel
  ),
  sales AS (
    SELECT
      public.vc_channel(a_source, a_medium) AS channel,
      CASE WHEN lvl >= 2 THEN coalesce(a_campaign, '') ELSE '' END AS campaign,
      CASE WHEN lvl >= 3 THEN coalesce(a_adset, '') ELSE '' END AS adset,
      CASE WHEN lvl >= 4 THEN coalesce(a_ad, '') ELSE '' END AS ad,
      count(*) FILTER (WHERE kind = 'new') AS new_sales,
      count(*) FILTER (WHERE kind = 'renewal') AS renewals,
      count(*) FILTER (WHERE kind = 'refund') AS refunds,
      coalesce(sum(gross_brl) FILTER (WHERE kind = 'new'), 0) AS new_revenue_brl,
      coalesce(sum(gross_brl), 0) AS revenue_brl,
      coalesce(sum(net_brl), 0) AS net_brl
    FROM rev_f
    GROUP BY 1, 2, 3, 4
  ),
  rows_ AS (
    SELECT
      coalesce(f.channel, s.channel) AS channel,
      coalesce(f.campaign, s.campaign) AS campaign,
      coalesce(f.adset, s.adset) AS adset,
      coalesce(f.ad, s.ad) AS ad,
      coalesce(f.visitors, 0) AS visitors,
      coalesce(f.quiz_starts, 0) AS quiz_starts,
      coalesce(f.offer_views, 0) AS offer_views,
      coalesce(f.checkouts, 0) AS checkouts,
      coalesce(s.new_sales, 0) AS new_sales,
      coalesce(s.renewals, 0) AS renewals,
      coalesce(s.refunds, 0) AS refunds,
      coalesce(s.new_revenue_brl, 0) AS new_revenue_brl,
      coalesce(s.revenue_brl, 0) AS revenue_brl,
      coalesce(s.net_brl, 0) AS net_brl
    FROM funnel f
    FULL OUTER JOIN sales s
      ON f.channel = s.channel AND f.campaign = s.campaign AND f.adset = s.adset AND f.ad = s.ad
  ),
  daily AS (
    SELECT d::date AS day,
      (SELECT count(DISTINCT e.visitor_id) FROM public.funnel_events e
        WHERE e.event = 'visit' AND (e.occurred_at AT TIME ZONE 'America/Sao_Paulo')::date = d::date
          AND e.occurred_at >= p_from AND e.occurred_at < p_to
          AND (p_funnel IS NULL OR coalesce(e.funnel, 'quiz') = p_funnel)) AS visitors,
      (SELECT count(*) FROM rev_f r
        WHERE r.kind = 'new' AND (r.occurred_at AT TIME ZONE 'America/Sao_Paulo')::date = d::date) AS new_sales,
      (SELECT coalesce(sum(r.gross_brl), 0) FROM rev_f r
        WHERE (r.occurred_at AT TIME ZONE 'America/Sao_Paulo')::date = d::date) AS revenue_brl
    FROM generate_series(
      (greatest(p_from, now() - interval '400 days') AT TIME ZONE 'America/Sao_Paulo')::date,
      (least(p_to, now()) AT TIME ZONE 'America/Sao_Paulo')::date,
      interval '1 day'
    ) AS d
  ),
  recent AS (
    SELECT r.id, r.occurred_at, r.kind, r.plan, r.currency, r.amount_minor, r.gross_brl,
      public.vc_channel(r.a_source, r.a_medium) AS channel, r.a_campaign AS campaign, r.a_adset AS adset, r.a_ad AS ad
    FROM rev_f r
    ORDER BY r.occurred_at DESC
    LIMIT 30
  ),
  funnels AS (
    SELECT f.name AS funnel,
      (SELECT count(DISTINCT e.visitor_id) FROM public.funnel_events e
        WHERE e.event = 'visit' AND coalesce(e.funnel, 'quiz') = f.name
          AND e.occurred_at >= p_from AND e.occurred_at < p_to) AS visitors,
      (SELECT count(DISTINCT e.visitor_id) FROM public.funnel_events e
        WHERE e.event = 'offer_view' AND coalesce(e.funnel, 'quiz') = f.name
          AND e.occurred_at >= p_from AND e.occurred_at < p_to) AS offer_views,
      (SELECT count(DISTINCT e.visitor_id) FROM public.funnel_events e
        WHERE e.event = 'checkout_start' AND coalesce(e.funnel, 'quiz') = f.name
          AND e.occurred_at >= p_from AND e.occurred_at < p_to) AS checkouts,
      (SELECT count(*) FROM rev r WHERE r.kind = 'new' AND r.a_funnel = f.name) AS new_sales,
      (SELECT coalesce(sum(r.gross_brl), 0) FROM rev r WHERE r.kind = 'new' AND r.a_funnel = f.name) AS new_revenue_brl
    FROM (VALUES ('quiz'), ('lp')) AS f(name)
  )
  SELECT jsonb_build_object(
    'group', p_group,
    'funnel', p_funnel,
    'funnels', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM funnels x), '[]'::jsonb),
    'rows', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.revenue_brl DESC, x.visitors DESC) FROM rows_ x), '[]'::jsonb),
    'totals', (SELECT jsonb_build_object(
        'visitors', (SELECT count(DISTINCT visitor_id) FROM ev WHERE event = 'visit'),
        'quiz_starts', (SELECT count(DISTINCT visitor_id) FROM ev WHERE event = 'quiz_start'),
        'offer_views', (SELECT count(DISTINCT visitor_id) FROM ev WHERE event = 'offer_view'),
        'checkouts', (SELECT count(DISTINCT visitor_id) FROM ev WHERE event = 'checkout_start'),
        'new_sales', (SELECT count(*) FROM rev_f WHERE kind = 'new'),
        'renewals', (SELECT count(*) FROM rev_f WHERE kind = 'renewal'),
        'refunds', (SELECT count(*) FROM rev_f WHERE kind = 'refund'),
        'new_revenue_brl', (SELECT coalesce(sum(gross_brl), 0) FROM rev_f WHERE kind = 'new'),
        'revenue_brl', (SELECT coalesce(sum(gross_brl), 0) FROM rev_f),
        'net_brl', (SELECT coalesce(sum(net_brl), 0) FROM rev_f)
      )),
    'daily', coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY d.day) FROM daily d), '[]'::jsonb),
    'recent', coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.occurred_at DESC) FROM recent r), '[]'::jsonb)
  ) INTO result;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_metrics(TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_metrics(TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT) TO service_role;
REVOKE ALL ON FUNCTION public.vc_channel(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vc_channel(TEXT, TEXT) TO service_role;
