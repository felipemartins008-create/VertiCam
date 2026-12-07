-- ============================================================
-- VERTICAM - RASTREIO PRÓPRIO DE ORIGEM (sem depender do pixel)
--   funnel_events     : etapas do funil por visitante anônimo (visita, quiz, oferta, checkout)
--   sale_attributions : origem gravada na compra (vem da metadata do checkout da Stripe)
--   revenue_events    : dinheiro de verdade (1ª cobrança, renovações, reembolsos) em BRL
--   admin_metrics()   : agregação usada pelo painel /admin (só service_role)
-- Nenhuma tabela é acessível por anon/authenticated: tudo passa pelas APIs do servidor.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.funnel_events (
  id BIGSERIAL PRIMARY KEY,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  visitor_id TEXT NOT NULL,
  event TEXT NOT NULL CHECK (event IN ('visit', 'quiz_start', 'offer_view', 'checkout_start')),
  source TEXT,
  medium TEXT,
  campaign TEXT,
  adset TEXT,
  ad TEXT,
  campaign_id TEXT,
  adset_id TEXT,
  ad_id TEXT,
  placement TEXT,
  first_source TEXT,
  first_medium TEXT,
  first_campaign TEXT,
  referrer_host TEXT,
  landing_path TEXT,
  click_id_type TEXT,
  in_app_browser TEXT,
  device TEXT,
  country TEXT,
  lang TEXT
);

CREATE INDEX IF NOT EXISTS idx_funnel_events_time ON public.funnel_events (occurred_at);
CREATE INDEX IF NOT EXISTS idx_funnel_events_event_time ON public.funnel_events (event, occurred_at);
CREATE INDEX IF NOT EXISTS idx_funnel_events_visitor ON public.funnel_events (visitor_id);
-- Uma visita por visitante por dia já basta; o app manda 1 por sessão e o índice evita duplicar etapas
CREATE UNIQUE INDEX IF NOT EXISTS uq_funnel_events_step_per_day
  ON public.funnel_events (visitor_id, event, ((occurred_at AT TIME ZONE 'America/Sao_Paulo')::date));

CREATE TABLE IF NOT EXISTS public.sale_attributions (
  checkout_session_id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  user_id UUID,
  visitor_id TEXT,
  plan TEXT,
  source TEXT,
  medium TEXT,
  campaign TEXT,
  adset TEXT,
  ad TEXT,
  campaign_id TEXT,
  adset_id TEXT,
  ad_id TEXT,
  placement TEXT,
  first_source TEXT,
  first_medium TEXT,
  first_campaign TEXT,
  referrer_host TEXT,
  landing_path TEXT,
  country TEXT
);

CREATE INDEX IF NOT EXISTS idx_sale_attr_subscription ON public.sale_attributions (stripe_subscription_id);
CREATE INDEX IF NOT EXISTS idx_sale_attr_customer ON public.sale_attributions (stripe_customer_id, created_at);

CREATE TABLE IF NOT EXISTS public.revenue_events (
  id TEXT PRIMARY KEY,               -- id da fatura (in_...) ou do reembolso (re_...)
  occurred_at TIMESTAMPTZ NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('new', 'renewal', 'other', 'refund')),
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  plan TEXT,
  currency TEXT,                     -- moeda que o cliente pagou
  amount_minor BIGINT,               -- valor na moeda do cliente (centavos; negativo no reembolso)
  gross_brl NUMERIC(12, 2),          -- valor convertido em BRL pela Stripe (negativo no reembolso)
  fee_brl NUMERIC(12, 2),
  net_brl NUMERIC(12, 2),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_revenue_events_time ON public.revenue_events (occurred_at);
CREATE INDEX IF NOT EXISTS idx_revenue_events_subscription ON public.revenue_events (stripe_subscription_id);
CREATE INDEX IF NOT EXISTS idx_revenue_events_customer ON public.revenue_events (stripe_customer_id);

ALTER TABLE public.funnel_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_attributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revenue_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.funnel_events, public.sale_attributions, public.revenue_events FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.funnel_events_id_seq FROM anon, authenticated;

-- Canal legível: "Pago · meta", "Orgânico · tiktok", "Indicação · google", "Direto"
CREATE OR REPLACE FUNCTION public.vc_channel(p_source TEXT, p_medium TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN coalesce(p_source, '') = '' THEN 'Direto'
    WHEN p_medium IN ('paid', 'cpc', 'ppc', 'paid_social', 'ads') THEN 'Pago · ' || p_source
    WHEN p_medium = 'organic' THEN 'Orgânico · ' || p_source
    WHEN p_medium = 'referral' THEN 'Indicação · ' || p_source
    ELSE coalesce(nullif(p_medium, ''), 'outro') || ' · ' || p_source
  END;
$$;

-- Relatório do painel. p_group: channel | campaign | adset | ad
CREATE OR REPLACE FUNCTION public.admin_metrics(p_from TIMESTAMPTZ, p_to TIMESTAMPTZ, p_group TEXT DEFAULT 'channel')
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
      coalesce(a_sub.ad, a_cus.ad) AS a_ad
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
    FROM rev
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
          AND e.occurred_at >= p_from AND e.occurred_at < p_to) AS visitors,
      (SELECT count(*) FROM public.revenue_events r
        WHERE r.kind = 'new' AND (r.occurred_at AT TIME ZONE 'America/Sao_Paulo')::date = d::date
          AND r.occurred_at >= p_from AND r.occurred_at < p_to) AS new_sales,
      (SELECT coalesce(sum(r.gross_brl), 0) FROM public.revenue_events r
        WHERE (r.occurred_at AT TIME ZONE 'America/Sao_Paulo')::date = d::date
          AND r.occurred_at >= p_from AND r.occurred_at < p_to) AS revenue_brl
    FROM generate_series(
      (greatest(p_from, now() - interval '400 days') AT TIME ZONE 'America/Sao_Paulo')::date,
      (least(p_to, now()) AT TIME ZONE 'America/Sao_Paulo')::date,
      interval '1 day'
    ) AS d
  ),
  recent AS (
    SELECT r.id, r.occurred_at, r.kind, r.plan, r.currency, r.amount_minor, r.gross_brl,
      public.vc_channel(r.a_source, r.a_medium) AS channel, r.a_campaign AS campaign, r.a_adset AS adset, r.a_ad AS ad
    FROM rev r
    ORDER BY r.occurred_at DESC
    LIMIT 30
  )
  SELECT jsonb_build_object(
    'group', p_group,
    'rows', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.revenue_brl DESC, x.visitors DESC) FROM rows_ x), '[]'::jsonb),
    'totals', (SELECT jsonb_build_object(
        'visitors', (SELECT count(DISTINCT visitor_id) FROM ev WHERE event = 'visit'),
        'quiz_starts', (SELECT count(DISTINCT visitor_id) FROM ev WHERE event = 'quiz_start'),
        'offer_views', (SELECT count(DISTINCT visitor_id) FROM ev WHERE event = 'offer_view'),
        'checkouts', (SELECT count(DISTINCT visitor_id) FROM ev WHERE event = 'checkout_start'),
        'new_sales', (SELECT count(*) FROM rev WHERE kind = 'new'),
        'renewals', (SELECT count(*) FROM rev WHERE kind = 'renewal'),
        'refunds', (SELECT count(*) FROM rev WHERE kind = 'refund'),
        'new_revenue_brl', (SELECT coalesce(sum(gross_brl), 0) FROM rev WHERE kind = 'new'),
        'revenue_brl', (SELECT coalesce(sum(gross_brl), 0) FROM rev),
        'net_brl', (SELECT coalesce(sum(net_brl), 0) FROM rev)
      )),
    'daily', coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY d.day) FROM daily d), '[]'::jsonb),
    'recent', coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.occurred_at DESC) FROM recent r), '[]'::jsonb)
  ) INTO result;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_metrics(TIMESTAMPTZ, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_metrics(TIMESTAMPTZ, TIMESTAMPTZ, TEXT) TO service_role;
REVOKE ALL ON FUNCTION public.vc_channel(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vc_channel(TEXT, TEXT) TO service_role;
