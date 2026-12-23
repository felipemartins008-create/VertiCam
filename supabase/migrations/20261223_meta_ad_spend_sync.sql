-- Gasto diário por anúncio do Meta Ads, sincronizado pelo Claude (conector do Meta), lido pelo painel /admin → Tráfego
CREATE TABLE IF NOT EXISTS public.meta_ad_spend (
  day date NOT NULL,
  ad_id text NOT NULL,
  ad_name text,
  adset_id text,
  adset_name text,
  campaign_id text,
  campaign_name text,
  status text,
  currency text NOT NULL DEFAULT 'BRL',
  spend numeric(12,2) NOT NULL DEFAULT 0,
  impressions integer NOT NULL DEFAULT 0,
  reach integer NOT NULL DEFAULT 0,
  link_clicks integer NOT NULL DEFAULT 0,
  landing_page_views integer NOT NULL DEFAULT 0,
  synced_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, ad_id)
);
ALTER TABLE public.meta_ad_spend ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.meta_sync_state (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  account_id text,
  account_name text,
  currency text,
  last_synced_at timestamptz
);
ALTER TABLE public.meta_sync_state ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.meta_ad_spend, public.meta_sync_state FROM anon, authenticated;
