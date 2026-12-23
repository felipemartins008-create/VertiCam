-- Painel de Tráfego (/admin → Tráfego): visitas, checkouts e vendas do tráfego PAGO por anúncio (ad_id)
-- e por funil (VSL x LP). O gasto vem da API do Meta no servidor (api/admin-metrics?mode=traffic).
CREATE OR REPLACE FUNCTION public.admin_traffic(p_from timestamptz, p_to timestamptz)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  WITH ev AS (
    SELECT coalesce(e.ad_id, '') AS ad_id, coalesce(e.funnel, 'quiz') AS funnel, e.visitor_id, e.event, e.occurred_at
    FROM public.funnel_events e
    WHERE e.occurred_at >= p_from AND e.occurred_at < p_to AND e.medium = 'paid'
  ),
  rev AS (
    SELECT r.kind, r.gross_brl, r.occurred_at,
      coalesce(a_sub.ad_id, a_cus.ad_id, '') AS ad_id,
      coalesce(a_sub.funnel, a_cus.funnel, 'quiz') AS funnel,
      coalesce(a_sub.medium, a_cus.medium) AS medium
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
  paid_rev AS (SELECT * FROM rev WHERE medium = 'paid'),
  ev_ad AS (
    SELECT ad_id,
      count(DISTINCT visitor_id) FILTER (WHERE event = 'visit') AS visitors,
      count(DISTINCT visitor_id) FILTER (WHERE event = 'offer_view') AS offer_views,
      count(DISTINCT visitor_id) FILTER (WHERE event = 'checkout_start') AS checkouts
    FROM ev GROUP BY 1
  ),
  rev_ad AS (
    SELECT ad_id,
      count(*) FILTER (WHERE kind = 'new') AS new_sales,
      coalesce(sum(gross_brl) FILTER (WHERE kind = 'new'), 0) AS new_revenue_brl,
      count(*) FILTER (WHERE kind = 'refund') AS refunds,
      coalesce(sum(gross_brl), 0) AS revenue_brl
    FROM paid_rev GROUP BY 1
  ),
  by_ad AS (
    SELECT coalesce(e.ad_id, r.ad_id) AS ad_id,
      coalesce(e.visitors, 0) AS visitors, coalesce(e.offer_views, 0) AS offer_views, coalesce(e.checkouts, 0) AS checkouts,
      coalesce(r.new_sales, 0) AS new_sales, coalesce(r.new_revenue_brl, 0) AS new_revenue_brl,
      coalesce(r.refunds, 0) AS refunds, coalesce(r.revenue_brl, 0) AS revenue_brl
    FROM ev_ad e FULL OUTER JOIN rev_ad r ON e.ad_id = r.ad_id
  ),
  by_funnel AS (
    SELECT f.name AS funnel,
      (SELECT count(DISTINCT visitor_id) FROM ev WHERE event = 'visit' AND funnel = f.name) AS visitors,
      (SELECT count(DISTINCT visitor_id) FROM ev WHERE event = 'offer_view' AND funnel = f.name) AS offer_views,
      (SELECT count(DISTINCT visitor_id) FROM ev WHERE event = 'checkout_start' AND funnel = f.name) AS checkouts,
      (SELECT count(*) FROM paid_rev WHERE kind = 'new' AND funnel = f.name) AS new_sales,
      (SELECT coalesce(sum(gross_brl), 0) FROM paid_rev WHERE kind = 'new' AND funnel = f.name) AS new_revenue_brl
    FROM (VALUES ('vsl'), ('lp')) AS f(name)
  ),
  daily AS (
    SELECT d::date AS day,
      (SELECT count(DISTINCT visitor_id) FROM ev
        WHERE event = 'visit' AND (occurred_at AT TIME ZONE 'America/Sao_Paulo')::date = d::date) AS visitors,
      (SELECT count(DISTINCT visitor_id) FROM ev
        WHERE event = 'checkout_start' AND (occurred_at AT TIME ZONE 'America/Sao_Paulo')::date = d::date) AS checkouts,
      (SELECT count(*) FROM paid_rev
        WHERE kind = 'new' AND (occurred_at AT TIME ZONE 'America/Sao_Paulo')::date = d::date) AS new_sales,
      (SELECT coalesce(sum(gross_brl), 0) FROM paid_rev
        WHERE kind = 'new' AND (occurred_at AT TIME ZONE 'America/Sao_Paulo')::date = d::date) AS new_revenue_brl
    FROM generate_series(
      (greatest(p_from, now() - interval '400 days') AT TIME ZONE 'America/Sao_Paulo')::date,
      (least(p_to, now()) AT TIME ZONE 'America/Sao_Paulo')::date,
      interval '1 day'
    ) AS d
  )
  SELECT jsonb_build_object(
    'by_ad', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM by_ad x), '[]'::jsonb),
    'by_funnel', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM by_funnel x), '[]'::jsonb),
    'daily', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.day) FROM daily x), '[]'::jsonb),
    'totals', jsonb_build_object(
      'visitors', (SELECT count(DISTINCT visitor_id) FROM ev WHERE event = 'visit'),
      'offer_views', (SELECT count(DISTINCT visitor_id) FROM ev WHERE event = 'offer_view'),
      'checkouts', (SELECT count(DISTINCT visitor_id) FROM ev WHERE event = 'checkout_start'),
      'new_sales', (SELECT count(*) FROM paid_rev WHERE kind = 'new'),
      'new_revenue_brl', (SELECT coalesce(sum(gross_brl), 0) FROM paid_rev WHERE kind = 'new'),
      'refunds', (SELECT count(*) FROM paid_rev WHERE kind = 'refund'),
      'revenue_brl', (SELECT coalesce(sum(gross_brl), 0) FROM paid_rev)
    )
  );
$function$;

REVOKE ALL ON FUNCTION public.admin_traffic(timestamptz, timestamptz) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_traffic(timestamptz, timestamptz) TO service_role;
