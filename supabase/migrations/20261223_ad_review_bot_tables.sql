-- Eventos de robôs de revisão de anúncio (Meta etc.): guardados à parte, fora das métricas do painel.
-- api/e.js manda para cá a visita paga feita fora do app (Instagram/Facebook/TikTok) e fora do país do mercado do link.
CREATE TABLE IF NOT EXISTS public.funnel_events_bots (LIKE public.funnel_events INCLUDING DEFAULTS);
CREATE TABLE IF NOT EXISTS public.vsl_events_bots (LIKE public.vsl_events INCLUDING DEFAULTS);
ALTER TABLE public.funnel_events_bots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vsl_events_bots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.funnel_events_bots, public.vsl_events_bots FROM anon, authenticated;
-- (o backfill de 23/12/2026 moveu 25 visitas e 19 eventos de VSL de EUA/IE/SE para estas tabelas)
