-- VSL Analytics (estilo VTurb) para /vsl e /lp
-- Tabela de eventos do player + RPC agregador com curva de retencao a cada 5s, KPIs e breakdowns

create table if not exists public.vsl_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  visitor_id text not null,
  session_id text not null,
  event text not null check (event in ('view', 'play', 'progress', 'pitch', 'cta_click')),
  lang text not null default 'pt',
  page text not null default '/vsl',
  sec integer not null default 0,
  duration integer not null default 377,
  device text not null default 'mobile',
  browser text not null default 'other',
  country text not null default 'XX',
  source text not null default 'direct'
);

create index if not exists idx_vsl_events_created_lang_event
  on public.vsl_events (created_at desc, lang, event);

create index if not exists idx_vsl_events_session_event
  on public.vsl_events (session_id, event);

alter table public.vsl_events enable row level security;

create or replace function public.vsl_analytics(
  p_from timestamptz,
  p_to timestamptz,
  p_lang text default null,
  p_page text default null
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
      coalesce(max(dur), 377) as video_duration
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
      day::text as day,
      count(*) filter (where has_view) as views,
      count(distinct visitor_id) filter (where has_view) as unique_views,
      count(*) filter (where has_play) as plays,
      count(distinct visitor_id) filter (where has_play) as unique_plays,
      count(distinct visitor_id) filter (where has_pitch) as pitch_users,
      count(*) filter (where has_cta) as cta_clicks
    from sess
    group by day
    order by day asc
  ),
  by_country as (
    select
      country as label,
      count(distinct visitor_id) filter (where has_view) as views,
      count(distinct visitor_id) filter (where has_play) as plays,
      count(distinct visitor_id) filter (where has_pitch) as pitch_users,
      count(*) filter (where has_cta) as cta_clicks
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
      count(*) filter (where has_cta) as cta_clicks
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
      count(*) filter (where has_cta) as cta_clicks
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
      count(*) filter (where has_cta) as cta_clicks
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
        'video_duration', k.video_duration
      ) from kpi k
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
    'by_country', coalesce((select jsonb_agg(to_jsonb(c)) from by_country c), '[]'::jsonb),
    'by_device', coalesce((select jsonb_agg(to_jsonb(d)) from by_device d), '[]'::jsonb),
    'by_browser', coalesce((select jsonb_agg(to_jsonb(b)) from by_browser b), '[]'::jsonb),
    'by_source', coalesce((select jsonb_agg(to_jsonb(s)) from by_source s), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.vsl_analytics(timestamptz, timestamptz, text, text) from public, anon, authenticated;
grant execute on function public.vsl_analytics(timestamptz, timestamptz, text, text) to service_role;
