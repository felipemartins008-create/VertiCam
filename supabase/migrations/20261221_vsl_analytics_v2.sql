-- VSL Analytics v2: Trackeamento por Criativo (ad), Campanha, Conjunto + Cruzamento Real com Vendas/Receita/RPV + Funil por Bloco

alter table public.vsl_events
  add column if not exists campaign text not null default '(sem campanha)',
  add column if not exists adset text not null default '(sem conjunto)',
  add column if not exists ad text not null default '(sem criativo)';

create index if not exists idx_vsl_events_created_ad
  on public.vsl_events (created_at desc, ad);

create index if not exists idx_vsl_events_visitor
  on public.vsl_events (visitor_id);

drop function if exists public.vsl_analytics(timestamptz, timestamptz, text, text);

create or replace function public.vsl_analytics(
  p_from timestamptz,
  p_to timestamptz,
  p_lang text default null,
  p_page text default null,
  p_ad text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  with base as (
    select *
    from public.vsl_events
    where created_at >= p_from
      and created_at < p_to
      and (p_lang is null or p_lang = 'all' or lang = p_lang)
      and (
        p_page is null or p_page = 'all'
        or (p_page = 'vsl' and page like '/vsl%')
        or (p_page = 'lp' and page = '/lp')
      )
      and (p_ad is null or p_ad = 'all' or ad = p_ad)
  ),
  sess as (
    select
      session_id,
      min(visitor_id) as visitor_id,
      min(lang) as lang,
      min(device) as device,
      min(browser) as browser,
      min(country) as country,
      min(source) as source,
      min(campaign) as campaign,
      min(adset) as adset,
      min(ad) as ad,
      min((created_at at time zone 'America/Sao_Paulo')::date) as day,
      bool_or(event = 'view') as has_view,
      bool_or(event = 'play') as has_play,
      bool_or(event = 'pitch') as has_pitch,
      bool_or(event = 'cta_click') as has_cta,
      coalesce(max(case when event in ('play', 'progress', 'pitch') then sec else 0 end), 0) as max_sec,
      coalesce(max(duration), 377) as dur
    from base
    group by session_id
  ),
  -- Cruza visitantes da VSL com vendas reais confirmadas pela Stripe (revenue_events kind = 'new')
  vsl_visitors as (
    select distinct visitor_id from sess
  ),
  sales_by_visitor as (
    select
      sa.visitor_id,
      count(distinct r.id) as sales_count,
      coalesce(sum(r.gross_brl), 0) as revenue_brl,
      min((r.occurred_at at time zone 'America/Sao_Paulo')::date) as sale_day
    from public.sale_attributions sa
    join public.revenue_events r
      on (
        (sa.stripe_subscription_id is not null and r.stripe_subscription_id = sa.stripe_subscription_id)
        or (sa.stripe_customer_id is not null and r.stripe_customer_id = sa.stripe_customer_id)
      )
    where sa.visitor_id in (select visitor_id from vsl_visitors)
      and r.kind = 'new'
      and r.occurred_at >= p_from
      and r.occurred_at < p_to + interval '7 days'
    group by sa.visitor_id
  ),
  kpi as (
    select
      count(*) filter (where has_view) as views,
      count(distinct visitor_id) filter (where has_view) as unique_views,
      count(*) filter (where has_play) as plays,
      count(distinct visitor_id) filter (where has_play) as unique_plays,
      count(distinct visitor_id) filter (where has_pitch) as pitch_users,
      count(*) filter (where has_cta) as cta_clicks,
      coalesce(round(avg(case when has_play then least(100.0, (max_sec::numeric / nullif(dur, 0)) * 100.0) end), 2), 0) as engagement_pct,
      coalesce(round(avg(case when has_play then max_sec::numeric end), 1), 0) as avg_watch_sec,
      coalesce(max(dur), 377) as video_duration,
      coalesce((select sum(sales_count) from sales_by_visitor), 0) as sales,
      coalesce((select round(sum(revenue_brl)::numeric, 2) from sales_by_visitor), 0) as revenue_brl
    from sess
  ),
  blocks_agg as (
    select
      count(*) filter (where has_play) as b_play,
      count(*) filter (where has_play and max_sec >= 15) as b_15s,
      count(*) filter (where has_play and max_sec >= 60) as b_60s,
      count(*) filter (where has_play and max_sec >= 180) as b_180s,
      count(*) filter (where has_pitch) as b_pitch
    from sess
  ),
  buckets as (
    select generate_series(0, greatest(60, (select video_duration from kpi)), 5) as sec
  ),
  ret as (
    select
      b.sec,
      (select count(*) from sess s where s.has_play and s.max_sec >= b.sec) as viewers
    from buckets b
  ),
  daily_agg as (
    select
      s.day::text as day,
      count(*) filter (where s.has_view) as views,
      count(distinct s.visitor_id) filter (where s.has_view) as unique_views,
      count(*) filter (where s.has_play) as plays,
      count(distinct s.visitor_id) filter (where s.has_play) as unique_plays,
      count(distinct s.visitor_id) filter (where s.has_pitch) as pitch_users,
      count(*) filter (where s.has_cta) as cta_clicks,
      coalesce((select sum(sv.sales_count) from sales_by_visitor sv where sv.sale_day = s.day), 0) as sales,
      coalesce((select round(sum(sv.revenue_brl)::numeric, 2) from sales_by_visitor sv where sv.sale_day = s.day), 0) as revenue_brl
    from sess s
    group by s.day
    order by s.day asc
  ),
  by_ad as (
    select
      s.ad as label,
      count(distinct s.visitor_id) filter (where s.has_view) as views,
      count(distinct s.visitor_id) filter (where s.has_play) as plays,
      count(distinct s.visitor_id) filter (where s.has_pitch) as pitch_users,
      count(*) filter (where s.has_cta) as cta_clicks,
      coalesce(sum(sv.sales_count), 0) as sales,
      coalesce(round(sum(sv.revenue_brl)::numeric, 2), 0) as revenue_brl
    from (select distinct visitor_id, ad, has_view, has_play, has_pitch, has_cta from sess) s
    left join sales_by_visitor sv on sv.visitor_id = s.visitor_id
    group by s.ad
    order by views desc
    limit 25
  ),
  by_campaign as (
    select
      s.campaign as label,
      count(distinct s.visitor_id) filter (where s.has_view) as views,
      count(distinct s.visitor_id) filter (where s.has_play) as plays,
      count(distinct s.visitor_id) filter (where s.has_pitch) as pitch_users,
      count(*) filter (where s.has_cta) as cta_clicks,
      coalesce(sum(sv.sales_count), 0) as sales,
      coalesce(round(sum(sv.revenue_brl)::numeric, 2), 0) as revenue_brl
    from (select distinct visitor_id, campaign, has_view, has_play, has_pitch, has_cta from sess) s
    left join sales_by_visitor sv on sv.visitor_id = s.visitor_id
    group by s.campaign
    order by views desc
    limit 20
  ),
  by_adset as (
    select
      s.adset as label,
      count(distinct s.visitor_id) filter (where s.has_view) as views,
      count(distinct s.visitor_id) filter (where s.has_play) as plays,
      count(distinct s.visitor_id) filter (where s.has_pitch) as pitch_users,
      count(*) filter (where s.has_cta) as cta_clicks,
      coalesce(sum(sv.sales_count), 0) as sales,
      coalesce(round(sum(sv.revenue_brl)::numeric, 2), 0) as revenue_brl
    from (select distinct visitor_id, adset, has_view, has_play, has_pitch, has_cta from sess) s
    left join sales_by_visitor sv on sv.visitor_id = s.visitor_id
    group by s.adset
    order by views desc
    limit 20
  ),
  by_country as (
    select
      country as label,
      count(distinct visitor_id) filter (where has_view) as views,
      count(distinct visitor_id) filter (where has_play) as plays,
      count(distinct visitor_id) filter (where has_pitch) as pitch_users,
      count(*) filter (where has_cta) as cta_clicks,
      0 as sales,
      0::numeric as revenue_brl
    from sess
    group by country
    order by views desc
    limit 12
  ),
  by_device as (
    select
      device as label,
      count(distinct visitor_id) filter (where has_view) as views,
      count(distinct visitor_id) filter (where has_play) as plays,
      count(distinct visitor_id) filter (where has_pitch) as pitch_users,
      count(*) filter (where has_cta) as cta_clicks,
      0 as sales,
      0::numeric as revenue_brl
    from sess
    group by device
    order by views desc
  ),
  by_browser as (
    select
      browser as label,
      count(distinct visitor_id) filter (where has_view) as views,
      count(distinct visitor_id) filter (where has_play) as plays,
      count(distinct visitor_id) filter (where has_pitch) as pitch_users,
      count(*) filter (where has_cta) as cta_clicks,
      0 as sales,
      0::numeric as revenue_brl
    from sess
    group by browser
    order by views desc
    limit 10
  ),
  by_source as (
    select
      source as label,
      count(distinct visitor_id) filter (where has_view) as views,
      count(distinct visitor_id) filter (where has_play) as plays,
      count(distinct visitor_id) filter (where has_pitch) as pitch_users,
      count(*) filter (where has_cta) as cta_clicks,
      0 as sales,
      0::numeric as revenue_brl
    from sess
    group by source
    order by views desc
    limit 12
  )
  select jsonb_build_object(
    'summary', (
      select jsonb_build_object(
        'views', k.views,
        'unique_views', k.unique_views,
        'plays', k.plays,
        'unique_plays', k.unique_plays,
        'play_rate', case when k.unique_views > 0 then round((k.unique_plays::numeric / k.unique_views) * 100.0, 2) else 0 end,
        'pitch_users', k.pitch_users,
        'pitch_retention', case when k.unique_plays > 0 then round((k.pitch_users::numeric / k.unique_plays) * 100.0, 2) else 0 end,
        'engagement_pct', k.engagement_pct,
        'cta_clicks', k.cta_clicks,
        'avg_watch_sec', k.avg_watch_sec,
        'video_duration', k.video_duration,
        'sales', k.sales,
        'revenue_brl', k.revenue_brl,
        'conv_rate', case when k.unique_plays > 0 then round((k.sales::numeric / k.unique_plays) * 100.0, 2) else 0 end,
        'rpv', case when k.unique_views > 0 then round((k.revenue_brl / k.unique_views)::numeric, 2) else 0 end
      ) from kpi k
    ),
    'blocks', (
      select jsonb_build_object(
        'play', b.b_play,
        'sec_15', b.b_15s,
        'sec_60', b.b_60s,
        'sec_180', b.b_180s,
        'pitch', b.b_pitch
      ) from blocks_agg b
    ),
    'retention', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'sec', r.sec,
          'viewers', r.viewers,
          'pct', case when (select plays from kpi) > 0 then round((r.viewers::numeric / (select plays from kpi)) * 100.0, 2) else 0 end
        ) order by r.sec
      ) from ret r
    ), '[]'::jsonb),
    'daily', coalesce((select jsonb_agg(to_jsonb(d)) from daily_agg d), '[]'::jsonb),
    'by_ad', coalesce((select jsonb_agg(to_jsonb(a)) from by_ad a), '[]'::jsonb),
    'by_campaign', coalesce((select jsonb_agg(to_jsonb(c)) from by_campaign c), '[]'::jsonb),
    'by_adset', coalesce((select jsonb_agg(to_jsonb(a)) from by_adset a), '[]'::jsonb),
    'by_country', coalesce((select jsonb_agg(to_jsonb(c)) from by_country c), '[]'::jsonb),
    'by_device', coalesce((select jsonb_agg(to_jsonb(d)) from by_device d), '[]'::jsonb),
    'by_browser', coalesce((select jsonb_agg(to_jsonb(b)) from by_browser b), '[]'::jsonb),
    'by_source', coalesce((select jsonb_agg(to_jsonb(s)) from by_source s), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.vsl_analytics(timestamptz, timestamptz, text, text, text) from public, anon, authenticated;
grant execute on function public.vsl_analytics(timestamptz, timestamptz, text, text, text) to service_role;
