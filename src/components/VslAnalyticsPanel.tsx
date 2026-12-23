import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Fonts } from '../theme/colors';
import { SubscriptionService } from '../services/supabase';

type Range = 'today' | 'yesterday' | '7d' | '30d' | 'all' | 'custom';
type LangFilter = 'all' | 'pt' | 'it';
type PageFilter = 'all' | 'vsl' | 'lp';
type SubTab =
  | 'retention'
  | 'speed'
  | 'ads'
  | 'campaigns'
  | 'adsets'
  | 'summary'
  | 'countries'
  | 'devices'
  | 'browsers'
  | 'sources';
type DailyMetric = 'plays' | 'unique_plays' | 'views' | 'unique_views' | 'cta_clicks' | 'sales' | 'revenue_brl';

interface SpeedSettings {
  speed_mode: 'ab' | 'fixed';
  speed_variants: number[];
  fixed_speed: number;
}

interface SpeedRow {
  speed: number;
  label: string;
  views: number;
  plays: number;
  play_sessions: number;
  sec_15: number;
  sec_60: number;
  sec_180: number;
  pitch_users: number;
  cta_clicks: number;
  engagement_pct: number;
  avg_watch_sec: number;
  sales: number;
  revenue_brl: number;
}

interface SpeedRetentionSeries {
  speed: number;
  label: string;
  plays: number;
  points: RetentionPoint[];
}

interface RetentionPoint {
  sec: number;
  viewers: number;
  pct: number;
}

interface DailyRow {
  day: string;
  views: number;
  unique_views: number;
  plays: number;
  unique_plays: number;
  pitch_users: number;
  cta_clicks: number;
  sales?: number;
  revenue_brl?: number;
}

interface BreakdownRow {
  label: string;
  views: number;
  plays: number;
  pitch_users: number;
  cta_clicks: number;
  sales?: number;
  revenue_brl?: number;
}

interface VslData {
  summary: {
    views: number;
    unique_views: number;
    plays: number;
    unique_plays: number;
    play_rate: number;
    pitch_users: number;
    pitch_retention: number;
    engagement_pct: number;
    cta_clicks: number;
    avg_watch_sec: number;
    video_duration: number;
    sales?: number;
    revenue_brl?: number;
    conv_rate?: number;
    rpv?: number;
  };
  blocks?: {
    play: number;
    sec_15: number;
    sec_60: number;
    sec_180: number;
    pitch: number;
  };
  retention: RetentionPoint[];
  by_speed?: SpeedRow[];
  retention_by_speed?: SpeedRetentionSeries[];
  speed_settings?: SpeedSettings;
  daily: DailyRow[];
  by_ad?: BreakdownRow[];
  by_campaign?: BreakdownRow[];
  by_adset?: BreakdownRow[];
  by_country: BreakdownRow[];
  by_device: BreakdownRow[];
  by_browser: BreakdownRow[];
  by_source: BreakdownRow[];
}

const VSL_CDN = 'https://pub-6960920f319e4c58af14637860f40925.r2.dev';

const SANS =
  Platform.OS === 'web'
    ? 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    : Fonts.body;
const MONO =
  Platform.OS === 'web'
    ? '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
    : Fonts.mono;
const CARD_SHADOW =
  Platform.OS === 'web'
    ? ({ boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05), 0 1px 2px rgba(15, 23, 42, 0.03)' } as any)
    : {};

const RANGES: Array<[Range, string]> = [
  ['today', 'Hoje'],
  ['yesterday', 'Ontem'],
  ['7d', '7 dias'],
  ['30d', '30 dias'],
  ['all', 'Tudo'],
  ['custom', '📅 Personalizar'],
];

const LANGS: Array<[LangFilter, string]> = [
  ['all', 'Todos'],
  ['pt', '🇧🇷 Português'],
  ['it', '🇮🇹 Italiano'],
];

const PAGES: Array<[PageFilter, string]> = [
  ['all', 'Todas'],
  ['vsl', 'Só /vsl (fechada)'],
  ['lp', 'Só /lp (aberta)'],
];

const SUBTABS: Array<[SubTab, string]> = [
  ['retention', 'Retenção Geral'],
  ['speed', '⚡ Teste de Velocidade'],
  ['ads', 'Criativos'],
  ['campaigns', 'Campanhas'],
  ['adsets', 'Conjuntos'],
  ['summary', 'Resumo & Evolução'],
  ['countries', 'Países'],
  ['devices', 'Dispositivos'],
  ['browsers', 'Navegadores'],
  ['sources', 'Origem'],
];

const SPEED_COLORS: Record<string, string> = {
  '1.0x': '#475569',
  '1.1x': '#2563EB',
  '1.15x': '#D97706',
  '1.2x': '#059669',
  '1.25x': '#7C3AED',
  '1.3x': '#E11D48',
};
const speedColor = (label: string, idx: number) =>
  SPEED_COLORS[label] || ['#2563EB', '#059669', '#D97706', '#7C3AED', '#E11D48'][idx % 5];

const DAILY_METRICS: Array<[DailyMetric, string]> = [
  ['plays', 'Plays'],
  ['unique_plays', 'Plays Únicos'],
  ['views', 'Visualizações'],
  ['cta_clicks', 'Cliques'],
  ['sales', 'Vendas'],
  ['revenue_brl', 'Receita (R$)'],
];

const fmtInt = (n: number | undefined | null) => (typeof n === 'number' ? n.toLocaleString('pt-BR') : '0');
const fmtPct = (n: number | undefined | null) => `${(typeof n === 'number' ? n : 0).toFixed(2).replace('.', ',')}%`;
const fmtBrl = (n: number | undefined | null) => {
  const v = typeof n === 'number' ? n : 0;
  try {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
  } catch {
    return `R$ ${v.toFixed(2)}`;
  }
};
const fmtSec = (s: number) => {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};

const todayIso = () => {
  const d = new Date(Date.now() - 3 * 3600000);
  return d.toISOString().slice(0, 10);
};
const daysAgoIso = (days: number) => {
  const d = new Date(Date.now() - 3 * 3600000 - days * 86400000);
  return d.toISOString().slice(0, 10);
};

export const VslAnalyticsPanel: React.FC = () => {
  const isMobile = useWindowDimensions().width < 640;
  const [range, setRange] = useState<Range>('30d');
  const [customFrom, setCustomFrom] = useState<string>(() => daysAgoIso(7));
  const [customTo, setCustomTo] = useState<string>(() => todayIso());
  const [appliedCustom, setAppliedCustom] = useState<{ from: string; to: string }>({
    from: daysAgoIso(7),
    to: todayIso(),
  });

  const [lang, setLang] = useState<LangFilter>('all');
  const [page, setPage] = useState<PageFilter>('all');
  const [selectedAd, setSelectedAd] = useState<string>('all');
  const [selectedSpeed, setSelectedSpeed] = useState<string>('all');
  const [subTab, setSubTab] = useState<SubTab>('retention');
  const [dailyMetric, setDailyMetric] = useState<DailyMetric>('plays');

  const [data, setData] = useState<VslData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [speedHoverIdx, setSpeedHoverIdx] = useState<number | null>(null);
  const [savingSpeedCfg, setSavingSpeedCfg] = useState(false);
  const [speedCfgMsg, setSpeedCfgMsg] = useState<string | null>(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [playSec, setPlaySec] = useState<number>(0);
  const videoRef = useRef<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await SubscriptionService.getAccessToken();
      if (!token) {
        setError('Sessão expirada. Faça login novamente.');
        setLoading(false);
        return;
      }
      const params: Record<string, string> = { mode: 'vsl', range, lang, page, ad: selectedAd, speed: selectedSpeed };
      if (range === 'custom') {
        params.from = appliedCustom.from;
        params.to = appliedCustom.to;
      }
      const qs = new URLSearchParams(params);
      const res = await fetch(`/api/admin-metrics?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          json.error === 'vsl_migration_pending'
            ? 'Rode a migration supabase/migrations/20261221_vsl_speed_test.sql no SQL Editor do Supabase para ativar o Teste de Velocidade.'
            : `Erro ao carregar métricas da VSL (${res.status}).`
        );
        setLoading(false);
        return;
      }
      setData(json as VslData);
    } catch {
      setError('Sem conexão com o servidor.');
    }
    setLoading(false);
  }, [range, appliedCustom, lang, page, selectedAd, selectedSpeed]);

  const saveSpeedSettings = async (next: SpeedSettings) => {
    setSavingSpeedCfg(true);
    setSpeedCfgMsg(null);
    try {
      const token = await SubscriptionService.getAccessToken();
      if (!token) {
        setSpeedCfgMsg('Sessão expirada.');
        setSavingSpeedCfg(false);
        return;
      }
      const res = await fetch('/api/admin-metrics?mode=vsl_speed_cfg', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSpeedCfgMsg(
          json.error === 'vsl_speed_migration_pending'
            ? 'Rode primeiro a migration supabase/migrations/20261221_vsl_speed_test.sql no SQL Editor do Supabase.'
            : `Erro ao salvar configuração (${res.status}).`
        );
      } else {
        setData((prev) => (prev ? { ...prev, speed_settings: json.speed_settings || next } : prev));
        setSpeedCfgMsg(
          next.speed_mode === 'fixed'
            ? `✅ Velocidade travada em ${next.fixed_speed}x para 100% dos novos visitantes.`
            : `✅ Teste A/B ativado (${next.speed_variants.map((v) => `${v}x`).join(' vs ')}).`
        );
      }
    } catch {
      setSpeedCfgMsg('Erro de rede ao salvar configuração.');
    }
    setSavingSpeedCfg(false);
  };

  useEffect(() => {
    load();
  }, [load]);

  const retention = useMemo(() => data?.retention || [], [data]);
  const videoSrc = lang === 'it' ? `${VSL_CDN}/it.mp4` : `${VSL_CDN}/pt.mp4`;
  const pitchSec = lang === 'it' ? 367 : 347;
  const maxDur = useMemo(() => {
    if (retention.length > 1) return retention[retention.length - 1].sec;
    return lang === 'it' ? 400 : 375;
  }, [retention, lang]);

  useEffect(() => {
    if (Platform.OS !== 'web' || isPlayingPreview || hoverIdx === null || !retention[hoverIdx]) return;
    const v = videoRef.current as HTMLVideoElement | null;
    if (v && v.readyState >= 1) {
      try {
        v.currentTime = retention[hoverIdx].sec;
      } catch {}
    }
  }, [hoverIdx, retention, isPlayingPreview]);

  useEffect(() => {
    setIsPlayingPreview(false);
    setPlaySec(0);
  }, [videoSrc]);

  const handleChartClick = (e: any) => {
    if (Platform.OS !== 'web' || retention.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = Math.round(relX * maxDur);
    const v = videoRef.current as HTMLVideoElement | null;
    if (!v) return;
    try {
      v.currentTime = targetSec;
      v.muted = false;
      setPlaySec(targetSec);
      const p = v.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
      setIsPlayingPreview(true);
    } catch {}
  };

  const togglePlayPreview = () => {
    const v = videoRef.current as HTMLVideoElement | null;
    if (!v || Platform.OS !== 'web') return;
    if (isPlayingPreview) {
      v.pause();
      setIsPlayingPreview(false);
    } else {
      v.muted = false;
      const p = v.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
      setIsPlayingPreview(true);
    }
  };

  const downloadCsv = () => {
    if (Platform.OS !== 'web' || !data) return;
    const lines = ['tempo_seg,tempo_mmss,visualizacoes,retencao_pct'];
    for (const r of data.retention) {
      lines.push(`${r.sec},${fmtSec(r.sec)},${r.viewers},${r.pct}`);
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `verticam_vsl_analytics_${lang}_${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const s = data?.summary;
  const activeIdx = isPlayingPreview
    ? Math.min(retention.length - 1, Math.max(0, Math.round((playSec / Math.max(1, maxDur)) * Math.max(0, retention.length - 1))))
    : hoverIdx;
  const activePoint = activeIdx !== null && retention[activeIdx] ? retention[activeIdx] : null;

  const retSvg = useMemo(() => {
    const W = 800;
    const H = 340;
    if (retention.length === 0) return { line: '', area: '', pitchX: 0, W, H };
    const pts = retention.map((r, i) => {
      const x = (i / Math.max(1, retention.length - 1)) * W;
      const y = H - (Math.min(100, Math.max(0, r.pct)) / 100) * H;
      return [x, y] as const;
    });
    const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const area = `${line} L${W},${H} L0,${H} Z`;
    const pitchX = Math.min(W, (pitchSec / Math.max(1, maxDur)) * W);
    return { line, area, pitchX, W, H };
  }, [retention, pitchSec, maxDur]);

  const dailySvg = useMemo(() => {
    const rows = data?.daily || [];
    const W = 800;
    const H = 220;
    if (rows.length === 0) return { line: '', area: '', maxVal: 10, rows, W, H };
    const vals = rows.map((r) => Number(r[dailyMetric] || 0));
    const maxVal = Math.max(4, ...vals);
    const pts = vals.map((v, i) => {
      const x = rows.length === 1 ? W / 2 : (i / (rows.length - 1)) * W;
      const y = H - (v / maxVal) * (H - 24) - 10;
      return [x, y] as const;
    });
    const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const area = rows.length > 1 ? `${line} L${W},${H} L0,${H} Z` : '';
    return { line, area, maxVal, rows, W, H };
  }, [data, dailyMetric]);

  const renderBlockFunnel = () => {
    const b = data?.blocks;
    if (!b || !s) return null;
    const base = Math.max(1, b.play);
    const p15 = (b.sec_15 / base) * 100;
    const p60 = (b.sec_60 / base) * 100;
    const p180 = (b.sec_180 / base) * 100;
    const pPitch = (b.pitch / base) * 100;

    const steps = [
      { title: 'Play Rate', sub: 'Vis. Únicas → Play', pct: s.play_rate, count: s.unique_plays, good: 55, warn: 35 },
      { title: 'Gancho (15s)', sub: 'Passou dos 15s', pct: b.play > 0 ? p15 : 0, count: b.sec_15, good: 70, warn: 50 },
      { title: 'Lead (1 min)', sub: 'Entrou no Mecanismo', pct: b.play > 0 ? p60 : 0, count: b.sec_60, good: 45, warn: 28 },
      { title: 'Mecanismo (3 min)', sub: 'Entendeu a Zona 20', pct: b.play > 0 ? p180 : 0, count: b.sec_180, good: 28, warn: 15 },
      { title: `Pitch (${fmtSec(pitchSec)})`, sub: 'Viu o Preço', pct: b.play > 0 ? pPitch : 0, count: b.pitch, good: 18, warn: 10 },
    ];

    let diag = 'Aguardando volume mínimo de plays para diagnóstico automático.';
    let diagTone: 'neutral' | 'warn' | 'good' = 'neutral';
    if (s.unique_views >= 20) {
      if (s.play_rate < 45) {
        diag = 'Gargalo no Play Rate (<45%): teste nova Headline ou botão de Play para gerar mais cliques.';
        diagTone = 'warn';
      } else if (p15 < 55) {
        diag = 'Queda forte nos primeiros 15s: o gancho inicial precisa prender mais atenção.';
        diagTone = 'warn';
      } else if (p60 < 30) {
        diag = 'Queda na Lead (15s–60s): reforce a dor emocional e a promessa do estudo.';
        diagTone = 'warn';
      } else if (pPitch < 12) {
        diag = 'Queda no Mecanismo (1m–5m): acelere o ritmo visual ou teste velocidade 1.1x/1.2x.';
        diagTone = 'warn';
      } else if (b.pitch >= 10 && (s.sales || 0) === 0) {
        diag = 'Chegam no Pitch mas não compram: revise oferta, ancoragem de preço ou fricção no checkout.';
        diagTone = 'warn';
      } else {
        diag = 'Funil saudável! Todos os blocos dentro ou acima dos benchmarks de VSL.';
        diagTone = 'good';
      }
    }

    const bannerStyle =
      diagTone === 'good'
        ? { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0', color: '#065F46' }
        : diagTone === 'warn'
          ? { backgroundColor: '#FFFBEB', borderColor: '#FDE68A', color: '#92400E' }
          : { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0', color: '#475569' };

    return (
      <View style={st.box}>
        <View style={st.boxHeader}>
          <Text style={st.boxTitle}>Funil por Bloco & Farol de Diagnóstico</Text>
          <View style={[st.diagBadge, { backgroundColor: bannerStyle.backgroundColor, borderColor: bannerStyle.borderColor }]}>
            <Text style={{ color: bannerStyle.color, fontSize: 12, fontWeight: '600', fontFamily: SANS }}>
              {diagTone === 'good' ? '✅ ' : diagTone === 'warn' ? '⚠ ' : 'ℹ '}
              {diag}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {steps.map((it) => {
            const color =
              b.play === 0 && it.title !== 'Play Rate'
                ? '#94A3B8'
                : it.pct >= it.good
                  ? '#059669'
                  : it.pct >= it.warn
                    ? '#D97706'
                    : '#DC2626';
            return (
              <View key={it.title} style={[st.blockCard, isMobile && st.cardMobile, { borderTopColor: color }]}>
                <Text style={{ color: '#475569', fontSize: 12, fontWeight: '700', fontFamily: SANS }}>{it.title}</Text>
                <Text style={{ color, fontSize: 24, fontWeight: '800', fontFamily: MONO }}>{fmtPct(it.pct)}</Text>
                <Text style={{ color: '#64748B', fontSize: 11.5, fontFamily: SANS }}>
                  {fmtInt(it.count)} · {it.sub}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    );
  };

  const renderKpiGrid = () => (
    <View style={st.kpiGrid}>
      {[
        { label: 'Visualizações', val: fmtInt(s?.views), accent: '#0F172A', metric: 'views' as DailyMetric },
        { label: 'Visualizações Únicas', val: fmtInt(s?.unique_views), accent: '#0F172A', metric: 'unique_views' as DailyMetric },
        { label: 'Plays', val: fmtInt(s?.plays), accent: '#2563EB', metric: 'plays' as DailyMetric },
        { label: 'Plays Únicos', val: fmtInt(s?.unique_plays), accent: '#2563EB', metric: 'unique_plays' as DailyMetric },
        { label: 'Play Rate', val: fmtPct(s?.play_rate), accent: '#059669' },
        { label: 'Retenção ao Pitch', val: fmtPct(s?.pitch_retention), accent: '#DC2626' },
        { label: 'Engajamento Médio', val: fmtPct(s?.engagement_pct), accent: '#D97706' },
        { label: 'Cliques no Botão', val: fmtInt(s?.cta_clicks), accent: '#059669', metric: 'cta_clicks' as DailyMetric },
        { label: 'Vendas (Stripe)', val: fmtInt(s?.sales || 0), accent: '#059669', metric: 'sales' as DailyMetric },
        { label: 'Conversão (Vendas ÷ Plays)', val: fmtPct(s?.conv_rate || 0), accent: '#059669' },
        { label: 'Receita Gerada', val: fmtBrl(s?.revenue_brl || 0), accent: '#059669', metric: 'revenue_brl' as DailyMetric },
        { label: 'RPV (Receita / View)', val: fmtBrl(s?.rpv || 0), accent: '#D97706' },
      ].map((card) => {
        const isSelected = subTab === 'summary' && card.metric && dailyMetric === card.metric;
        return (
          <TouchableOpacity
            key={card.label}
            activeOpacity={card.metric ? 0.8 : 1}
            onPress={() => {
              if (card.metric) setDailyMetric(card.metric);
            }}
            style={[st.kpiCard, isMobile && st.cardMobile, isSelected && st.kpiCardActive]}
          >
            <Text style={st.kpiLabel}>{card.label}</Text>
            <Text style={[st.kpiVal, { color: card.accent }]}>{card.val}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  const renderBreakdown = (rows: BreakdownRow[], title: string, showRevenue = false, clickableAd = false) => (
    <View style={st.box}>
      <Text style={st.boxTitle}>{title}</Text>
      {clickableAd ? (
        <Text style={st.boxSub}>
          Clique em qualquer criativo abaixo para filtrar a Curva de Retenção só para aquele anúncio.
        </Text>
      ) : null}
      {rows.length === 0 ? (
        <Text style={st.empty}>Sem dados neste período ainda.</Text>
      ) : (
        <View style={st.tableWrap}>
          <View style={[st.tableRow, st.tableHead]}>
            <Text style={[st.th, { flex: 1.9 }]}>Nome</Text>
            <Text style={st.th}>Vis.</Text>
            <Text style={st.th}>Plays</Text>
            <Text style={st.th}>Play Rate</Text>
            <Text style={st.th}>Pitch</Text>
            <Text style={st.th}>Cliques</Text>
            {showRevenue ? (
              <>
                <Text style={st.th}>Vendas</Text>
                <Text style={st.th}>Receita</Text>
                <Text style={st.th}>RPV</Text>
              </>
            ) : null}
          </View>
          {rows.map((r) => {
            const pr = r.views > 0 ? (r.plays / r.views) * 100 : 0;
            const pit = r.plays > 0 ? (r.pitch_users / r.plays) * 100 : 0;
            const rpv = r.views > 0 ? Number(r.revenue_brl || 0) / r.views : 0;
            return (
              <TouchableOpacity
                key={r.label}
                activeOpacity={clickableAd ? 0.75 : 1}
                onPress={() => {
                  if (clickableAd) {
                    setSelectedAd(r.label);
                    setSubTab('retention');
                  }
                }}
                style={st.tableRow}
              >
                <Text
                  style={[st.td, { flex: 1.9, fontWeight: '700', color: clickableAd ? '#2563EB' : '#0F172A' }]}
                  numberOfLines={1}
                >
                  {r.label}
                </Text>
                <Text style={st.tdMono}>{fmtInt(r.views)}</Text>
                <Text style={[st.tdMono, { color: '#2563EB', fontWeight: '700' }]}>{fmtInt(r.plays)}</Text>
                <Text style={[st.tdMono, { color: '#059669', fontWeight: '700' }]}>{fmtPct(pr)}</Text>
                <Text style={[st.tdMono, { color: '#DC2626', fontWeight: '700' }]}>{fmtPct(pit)}</Text>
                <Text style={st.tdMono}>{fmtInt(r.cta_clicks)}</Text>
                {showRevenue ? (
                  <>
                    <Text style={[st.tdMono, { color: '#059669', fontWeight: '800' }]}>{fmtInt(r.sales || 0)}</Text>
                    <Text style={[st.tdMono, { color: '#059669', fontWeight: '700' }]}>{fmtBrl(r.revenue_brl || 0)}</Text>
                    <Text style={[st.tdMono, { color: '#D97706', fontWeight: '700' }]}>{fmtBrl(rpv)}</Text>
                  </>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );

  const renderSpeedTest = () => {
    const cfg: SpeedSettings = data?.speed_settings || {
      speed_mode: 'ab',
      speed_variants: [1.0, 1.1, 1.2],
      fixed_speed: 1.0,
    };
    const rows = data?.by_speed || [];
    const series = (data?.retention_by_speed || []).filter((sr) => Array.isArray(sr.points) && sr.points.length > 0);
    const maxSeriesPoints = series.length > 0 ? series[0].points.length : 0;
    const seriesDur = maxSeriesPoints > 1 ? series[0].points[maxSeriesPoints - 1].sec : maxDur;
    const W = 800;
    const H = 290;
    const spPitchX = Math.min(W, (pitchSec / Math.max(1, seriesDur)) * W);

    let winnerSpeed: number | null = null;
    if (rows.length >= 2) {
      const candidates = rows.filter((r) => r.plays >= 1);
      if (candidates.length >= 2) {
        const sorted = [...candidates].sort((a, b) => {
          const pa = a.plays > 0 ? a.pitch_users / a.plays : 0;
          const pb = b.plays > 0 ? b.pitch_users / b.plays : 0;
          if (Math.abs(pb - pa) > 0.001) return pb - pa;
          return (b.engagement_pct || 0) - (a.engagement_pct || 0);
        });
        winnerSpeed = sorted[0].speed;
      }
    }

    const isPresetAb1 =
      cfg.speed_mode === 'ab' &&
      cfg.speed_variants.length === 3 &&
      cfg.speed_variants.includes(1.0) &&
      cfg.speed_variants.includes(1.1) &&
      cfg.speed_variants.includes(1.2);
    const isPresetAb2 =
      cfg.speed_mode === 'ab' &&
      cfg.speed_variants.length === 3 &&
      cfg.speed_variants.includes(1.0) &&
      cfg.speed_variants.includes(1.15) &&
      cfg.speed_variants.includes(1.25);

    return (
      <View style={{ gap: 18 }}>
        {/* Painel de Controle do Teste A/B */}
        <View style={st.box}>
          <View style={st.boxHeader}>
            <View style={{ gap: 4, flexShrink: 1, minWidth: 0 }}>
              <Text style={st.boxTitle}>⚡ Teste A/B de Velocidade de Reprodução</Text>
              <Text style={st.boxSub}>
                {cfg.speed_mode === 'ab'
                  ? `Dividindo visitantes igualmente entre ${cfg.speed_variants.map((v) => `${v}x`).join(' · ')} (tom da voz preservado).`
                  : `Velocidade travada em ${cfg.fixed_speed}x para 100% dos novos visitantes.`}
              </Text>
            </View>
            <View
              style={[
                st.statusPill,
                cfg.speed_mode === 'ab'
                  ? { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }
                  : { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' },
              ]}
            >
              <Text
                style={{
                  color: cfg.speed_mode === 'ab' ? '#047857' : '#1D4ED8',
                  fontSize: 12,
                  fontWeight: '700',
                  fontFamily: SANS,
                }}
              >
                {cfg.speed_mode === 'ab' ? '🟢 Teste A/B Ativo' : `🔒 Fixa em ${cfg.fixed_speed}x`}
              </Text>
            </View>
          </View>

          <View style={[st.chipGroup, { gap: 8, marginTop: 4 }]}>
            <TouchableOpacity
              disabled={savingSpeedCfg}
              onPress={() => saveSpeedSettings({ speed_mode: 'ab', speed_variants: [1.0, 1.1, 1.2], fixed_speed: cfg.fixed_speed })}
              style={[st.chip, isPresetAb1 && st.chipOn]}
            >
              <Text style={[st.chipText, isPresetAb1 && st.chipTextOn]}>🧪 A/B Padrão (1.0x / 1.1x / 1.2x)</Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={savingSpeedCfg}
              onPress={() => saveSpeedSettings({ speed_mode: 'ab', speed_variants: [1.0, 1.15, 1.25], fixed_speed: cfg.fixed_speed })}
              style={[st.chip, isPresetAb2 && st.chipOn]}
            >
              <Text style={[st.chipText, isPresetAb2 && st.chipTextOn]}>🧪 A/B Rápido (1.0x / 1.15x / 1.25x)</Text>
            </TouchableOpacity>
            {[1.0, 1.1, 1.15, 1.2, 1.25].map((sp) => {
              const active = cfg.speed_mode === 'fixed' && Math.abs(cfg.fixed_speed - sp) < 0.01;
              return (
                <TouchableOpacity
                  key={sp}
                  disabled={savingSpeedCfg}
                  onPress={() => saveSpeedSettings({ speed_mode: 'fixed', speed_variants: cfg.speed_variants, fixed_speed: sp })}
                  style={[st.chip, active && st.chipOn]}
                >
                  <Text style={[st.chipText, active && st.chipTextOn]}>🔒 Fixar {sp}x</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {speedCfgMsg ? (
            <Text
              style={{
                color: speedCfgMsg.startsWith('✅') ? '#059669' : '#DC2626',
                fontSize: 12.5,
                marginTop: 10,
                fontWeight: '700',
                fontFamily: SANS,
              }}
            >
              {speedCfgMsg}
            </Text>
          ) : null}

          <Text style={{ color: '#64748B', fontSize: 12, marginTop: 10, fontFamily: SANS }}>
            Dica: abra <Text style={{ fontFamily: MONO, color: '#0F172A' }}>/vsl?speed=1.1</Text> ou{' '}
            <Text style={{ fontFamily: MONO, color: '#0F172A' }}>/vsl?speed=1.2</Text> no celular para testar ao vivo.
          </Text>
        </View>

        {/* Gráfico Comparativo Sobreposto (Tema Claro) */}
        <View style={st.box}>
          <View style={st.boxHeader}>
            <Text style={st.boxTitle}>Curvas de Retenção Sobrepostas por Velocidade</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
              {series.map((sr, i) => (
                <View key={sr.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: speedColor(sr.label, i) }} />
                  <Text style={{ color: '#0F172A', fontSize: 12.5, fontWeight: '700', fontFamily: SANS }}>
                    {sr.label}{' '}
                    <Text style={{ color: '#64748B', fontWeight: '500' }}>({fmtInt(sr.plays)} plays)</Text>
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {series.length === 0 ? (
            <Text style={st.empty}>
              Ainda não há plays registrados com dados de velocidade neste período. Assim que novos visitantes assistirem, as curvas aparecerão sobrepostas aqui.
            </Text>
          ) : Platform.OS === 'web' ? (
            <>
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  height: 300,
                  borderRadius: 12,
                  overflow: 'hidden',
                  backgroundColor: '#FAFBFC',
                  border: '1px solid #E2E8F0',
                  userSelect: 'none',
                  cursor: 'crosshair',
                }}
                onMouseMove={(e) => {
                  if (maxSeriesPoints <= 1) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  setSpeedHoverIdx(Math.round(relX * (maxSeriesPoints - 1)));
                }}
                onMouseLeave={() => setSpeedHoverIdx(null)}
              >
                {[100, 80, 60, 40, 20, 0].map((v) => (
                  <div
                    key={v}
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      top: `${100 - v}%`,
                      borderTop: '1px solid #E2E8F0',
                      pointerEvents: 'none',
                    }}
                  >
                    <span style={{ fontSize: 11, color: '#64748B', paddingLeft: 8, fontFamily: 'monospace' }}>{v}%</span>
                  </div>
                ))}

                <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
                  <line x1={spPitchX} y1={0} x2={spPitchX} y2={H} stroke="#DC2626" strokeWidth="2" strokeDasharray="6 6" />
                  {series.map((sr, sIdx) => {
                    const col = speedColor(sr.label, sIdx);
                    const d = sr.points
                      .map((p, i) => {
                        const x = (i / Math.max(1, sr.points.length - 1)) * W;
                        const y = H - (Math.min(100, Math.max(0, p.pct)) / 100) * H;
                        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ');
                    return <path key={sr.label} d={d} fill="none" stroke={col} strokeWidth="3" />;
                  })}
                  {speedHoverIdx !== null && maxSeriesPoints > 1 ? (
                    <line
                      x1={(speedHoverIdx / (maxSeriesPoints - 1)) * W}
                      y1={0}
                      x2={(speedHoverIdx / (maxSeriesPoints - 1)) * W}
                      y2={H}
                      stroke="#94A3B8"
                      strokeWidth="1.5"
                      strokeDasharray="4 4"
                    />
                  ) : null}
                </svg>

                {speedHoverIdx !== null && series[0]?.points[speedHoverIdx] ? (
                  <div
                    style={{
                      position: 'absolute',
                      top: 14,
                      left: `${Math.min(68, Math.max(6, (speedHoverIdx / Math.max(1, maxSeriesPoints - 1)) * 100 + 2))}%`,
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #CBD5E1',
                      borderRadius: 10,
                      padding: '10px 14px',
                      color: '#0F172A',
                      fontSize: 12.5,
                      lineHeight: 1.6,
                      pointerEvents: 'none',
                      boxShadow: '0 8px 24px rgba(15,23,42,0.12)',
                    }}
                  >
                    <div style={{ fontWeight: 700, marginBottom: 4, color: '#64748B' }}>
                      Tempo: {fmtSec(series[0].points[speedHoverIdx].sec)}
                    </div>
                    {series.map((sr, i) => {
                      const pt = sr.points[speedHoverIdx];
                      if (!pt) return null;
                      return (
                        <div key={sr.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: speedColor(sr.label, i), display: 'inline-block' }} />
                          <span style={{ fontWeight: 700 }}>{sr.label}:</span>
                          <span style={{ color: speedColor(sr.label, i), fontWeight: 800 }}>{fmtPct(pt.pct)}</span>
                          <span style={{ color: '#64748B' }}>({fmtInt(pt.viewers)})</span>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                {[0, 0.25, 0.5, 0.75, 1].map((k) => (
                  <Text key={k} style={st.axisLabel}>
                    {fmtSec(Math.round(seriesDur * k))}
                  </Text>
                ))}
              </View>
            </>
          ) : null}
        </View>

        {/* Placar Comparativo por Velocidade */}
        <View style={st.box}>
          <Text style={st.boxTitle}>Placar do Teste de Velocidade</Text>
          <Text style={st.boxSub}>Clique em qualquer velocidade para abrir sua curva sobre o vídeo.</Text>
          {rows.length === 0 ? (
            <Text style={st.empty}>Sem dados de velocidade neste período ainda.</Text>
          ) : (
            <View style={st.tableWrap}>
              <View style={[st.tableRow, st.tableHead]}>
                <Text style={[st.th, { flex: 1.4 }]}>Velocidade</Text>
                <Text style={st.th}>Vis.</Text>
                <Text style={st.th}>Plays</Text>
                <Text style={st.th}>15s</Text>
                <Text style={st.th}>1 min</Text>
                <Text style={st.th}>3 min</Text>
                <Text style={st.th}>Pitch</Text>
                <Text style={st.th}>Engaj.</Text>
                <Text style={st.th}>Vendas</Text>
                <Text style={st.th}>RPV</Text>
                <Text style={[st.th, { flex: 1.2 }]}>Ação</Text>
              </View>
              {rows.map((r, idx) => {
                const isWinner = winnerSpeed !== null && Math.abs(r.speed - winnerSpeed) < 0.01;
                const pBase = Math.max(1, r.play_sessions || r.plays);
                const p15 = r.play_sessions > 0 ? (r.sec_15 / pBase) * 100 : 0;
                const p60 = r.play_sessions > 0 ? (r.sec_60 / pBase) * 100 : 0;
                const p180 = r.play_sessions > 0 ? (r.sec_180 / pBase) * 100 : 0;
                const pPitch = r.plays > 0 ? (r.pitch_users / r.plays) * 100 : 0;
                const rpv = r.views > 0 ? Number(r.revenue_brl || 0) / r.views : 0;
                const col = speedColor(r.label, idx);
                return (
                  <View
                    key={r.label}
                    style={[
                      st.tableRow,
                      isWinner && { backgroundColor: '#ECFDF5', borderRadius: 10 },
                    ]}
                  >
                    <TouchableOpacity
                      style={{ flex: 1.4, flexDirection: 'row', alignItems: 'center', gap: 7 }}
                      onPress={() => {
                        setSelectedSpeed(String(r.speed));
                        setSubTab('retention');
                      }}
                    >
                      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: col }} />
                      <Text style={{ color: col, fontWeight: '800', fontSize: 13.5, fontFamily: MONO }}>
                        {r.label} {isWinner ? '🏆' : ''}
                      </Text>
                    </TouchableOpacity>
                    <Text style={st.tdMono}>{fmtInt(r.views)}</Text>
                    <Text style={[st.tdMono, { color: '#2563EB', fontWeight: '700' }]}>{fmtInt(r.plays)}</Text>
                    <Text style={st.tdMono}>{fmtPct(p15)}</Text>
                    <Text style={st.tdMono}>{fmtPct(p60)}</Text>
                    <Text style={st.tdMono}>{fmtPct(p180)}</Text>
                    <Text style={[st.tdMono, { color: isWinner ? '#059669' : '#DC2626', fontWeight: '800' }]}>{fmtPct(pPitch)}</Text>
                    <Text style={[st.tdMono, { color: '#D97706', fontWeight: '700' }]}>{fmtPct(r.engagement_pct)}</Text>
                    <Text style={[st.tdMono, { color: '#059669', fontWeight: '800' }]}>{fmtInt(r.sales)}</Text>
                    <Text style={[st.tdMono, { color: '#D97706', fontWeight: '700' }]}>{fmtBrl(rpv)}</Text>
                    <View style={{ flex: 1.2 }}>
                      <TouchableOpacity
                        disabled={savingSpeedCfg}
                        onPress={() =>
                          saveSpeedSettings({ speed_mode: 'fixed', speed_variants: cfg.speed_variants, fixed_speed: r.speed })
                        }
                        style={[
                          st.actionBtn,
                          { paddingVertical: 6, paddingHorizontal: 10, alignSelf: 'flex-start' },
                          isWinner && { backgroundColor: '#059669', borderColor: '#059669' },
                        ]}
                      >
                        <Text
                          style={{
                            color: isWinner ? '#FFFFFF' : '#0F172A',
                            fontSize: 11.5,
                            fontWeight: '700',
                            fontFamily: SANS,
                          }}
                        >
                          Aplicar {r.label}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={{ gap: 18 }}>
      {/* Barra de Filtros organizada em card branco limpo */}
      <View style={st.filterCard}>
        <View style={st.filterRow}>
          <View style={st.filterSection}>
            <Text style={st.filterLabel}>PERÍODO</Text>
            <View style={st.chipGroup}>
              {RANGES.map(([id, label]) => (
                <TouchableOpacity key={id} onPress={() => setRange(id)} style={[st.chip, range === id && st.chipOn]}>
                  <Text style={[st.chipText, range === id && st.chipTextOn]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity onPress={load} style={st.actionBtn}>
              <Text style={st.actionBtnText}>↻ Atualizar</Text>
            </TouchableOpacity>
            {Platform.OS === 'web' && data ? (
              <TouchableOpacity onPress={downloadCsv} style={st.actionBtn}>
                <Text style={st.actionBtnText}>↓ CSV</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <View style={st.filterDivider} />

        <View style={st.filterRow}>
          <View style={st.filterSection}>
            <Text style={st.filterLabel}>IDIOMA</Text>
            <View style={st.chipGroup}>
              {LANGS.map(([id, label]) => (
                <TouchableOpacity key={id} onPress={() => setLang(id)} style={[st.chip, lang === id && st.chipOn]}>
                  <Text style={[st.chipText, lang === id && st.chipTextOn]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <View style={st.filterSection}>
            <Text style={st.filterLabel}>PÁGINA</Text>
            <View style={st.chipGroup}>
              {PAGES.map(([id, label]) => (
                <TouchableOpacity key={id} onPress={() => setPage(id)} style={[st.chip, page === id && st.chipOn]}>
                  <Text style={[st.chipText, page === id && st.chipTextOn]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        {/* Seletor de datas personalizadas */}
        {range === 'custom' && Platform.OS === 'web' ? (
          <>
            <View style={st.filterDivider} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
              <Text style={{ color: '#475569', fontSize: 12.5, fontWeight: '700', fontFamily: SANS }}>De:</Text>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                style={{
                  backgroundColor: '#FFFFFF',
                  color: '#0F172A',
                  border: '1px solid #CBD5E1',
                  borderRadius: 8,
                  padding: '6px 10px',
                  fontSize: 13,
                  fontFamily: 'Inter, sans-serif',
                }}
              />
              <Text style={{ color: '#475569', fontSize: 12.5, fontWeight: '700', fontFamily: SANS }}>Até:</Text>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                style={{
                  backgroundColor: '#FFFFFF',
                  color: '#0F172A',
                  border: '1px solid #CBD5E1',
                  borderRadius: 8,
                  padding: '6px 10px',
                  fontSize: 13,
                  fontFamily: 'Inter, sans-serif',
                }}
              />
              <TouchableOpacity
                onPress={() => setAppliedCustom({ from: customFrom, to: customTo })}
                style={[st.actionBtn, { backgroundColor: '#0F172A', borderColor: '#0F172A' }]}
              >
                <Text style={[st.actionBtnText, { color: '#FFFFFF' }]}>Aplicar período</Text>
              </TouchableOpacity>
            </View>
          </>
        ) : null}
      </View>

      {/* Pills quando um criativo ou velocidade específica está filtrada */}
      {selectedAd !== 'all' || selectedSpeed !== 'all' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          {selectedAd !== 'all' ? (
            <View style={[st.activeFilterPill, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}>
              <Text style={{ color: '#B91C1C', fontSize: 12.5, fontWeight: '700', fontFamily: SANS }}>
                🎯 Criativo: {selectedAd}
              </Text>
              <TouchableOpacity onPress={() => setSelectedAd('all')}>
                <Text style={{ color: '#B91C1C', fontWeight: '900', fontSize: 13 }}>✕</Text>
              </TouchableOpacity>
            </View>
          ) : null}
          {selectedSpeed !== 'all' ? (
            <View style={[st.activeFilterPill, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
              <Text style={{ color: '#1D4ED8', fontSize: 12.5, fontWeight: '700', fontFamily: SANS }}>
                ⚡ Velocidade: {selectedSpeed}x
              </Text>
              <TouchableOpacity onPress={() => setSelectedSpeed('all')}>
                <Text style={{ color: '#1D4ED8', fontWeight: '900', fontSize: 13 }}>✕</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Sub-abas estilo VTurb (barra branca com underline azul) */}
      <View style={st.subTabBar}>
        {SUBTABS.map(([id, label]) => (
          <TouchableOpacity key={id} onPress={() => setSubTab(id)} style={[st.subTab, subTab === id && st.subTabOn]}>
            <Text style={[st.subTabText, subTab === id && st.subTabTextOn]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={[st.box, { padding: 48, alignItems: 'center' }]}>
          <ActivityIndicator color="#2563EB" />
        </View>
      ) : error ? (
        <View style={[st.box, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}>
          <Text style={{ color: '#B91C1C', fontSize: 14, lineHeight: 21, fontFamily: SANS }}>{error}</Text>
        </View>
      ) : (
        <>
          {subTab === 'retention' ? (
            <>
              {renderBlockFunnel()}

              <View style={st.box}>
                <View style={st.boxHeader}>
                  <View style={{ gap: 2, flexShrink: 1, minWidth: 0 }}>
                    <Text style={st.boxTitle}>Curva de Retenção Geral</Text>
                    <Text style={st.boxSub}>
                      Passe o mouse para ver a cena exata ou clique em qualquer ponto para assistir com áudio.
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Text style={{ color: '#64748B', fontSize: 12, fontFamily: MONO }}>
                      Pitch: {fmtSec(pitchSec)} · Médio: {fmtSec(s?.avg_watch_sec || 0)}
                    </Text>
                    {Platform.OS === 'web' ? (
                      <TouchableOpacity
                        onPress={togglePlayPreview}
                        style={[
                          st.actionBtn,
                          isPlayingPreview && { backgroundColor: '#E61E2A', borderColor: '#E61E2A' },
                        ]}
                      >
                        <Text style={[st.actionBtnText, isPlayingPreview && { color: '#FFFFFF' }]}>
                          {isPlayingPreview ? `⏸ Pausar (${fmtSec(playSec)})` : '▶ Assistir'}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>

                {Platform.OS === 'web' ? (
                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      height: 365,
                      borderRadius: 14,
                      overflow: 'hidden',
                      backgroundColor: '#09090B',
                      border: isPlayingPreview ? '2px solid #2563EB' : '1px solid #CBD5E1',
                      userSelect: 'none',
                      cursor: 'pointer',
                    }}
                    onClick={handleChartClick}
                    onMouseMove={(e) => {
                      if (retention.length === 0 || isPlayingPreview) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      setHoverIdx(Math.round(relX * (retention.length - 1)));
                    }}
                    onMouseLeave={() => {
                      if (!isPlayingPreview) setHoverIdx(null);
                    }}
                  >
                    <video
                      key={videoSrc}
                      ref={videoRef}
                      src={videoSrc}
                      muted={!isPlayingPreview}
                      playsInline
                      preload="metadata"
                      onTimeUpdate={(e) => {
                        if (isPlayingPreview) setPlaySec(Math.floor(e.currentTarget.currentTime));
                      }}
                      onEnded={() => setIsPlayingPreview(false)}
                      style={{
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                        opacity: isPlayingPreview ? 0.82 : 0.45,
                        transition: 'opacity 0.2s ease',
                        pointerEvents: 'none',
                      }}
                    />

                    {[100, 80, 60, 40, 20, 0].map((v) => (
                      <div
                        key={v}
                        style={{
                          position: 'absolute',
                          left: 0,
                          right: 0,
                          top: `${100 - v}%`,
                          borderTop: '1px solid rgba(255,255,255,0.1)',
                          pointerEvents: 'none',
                        }}
                      >
                        <span style={{ fontSize: 11, color: '#CBD5E1', paddingLeft: 8, fontFamily: 'monospace' }}>{v}%</span>
                      </div>
                    ))}

                    <svg
                      viewBox={`0 0 ${retSvg.W} ${retSvg.H}`}
                      preserveAspectRatio="none"
                      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
                    >
                      {retSvg.area ? <path d={retSvg.area} fill="rgba(34, 197, 94, 0.24)" /> : null}
                      {retSvg.line ? <path d={retSvg.line} fill="none" stroke="#22C55E" strokeWidth="3" /> : null}
                      <line x1={retSvg.pitchX} y1={0} x2={retSvg.pitchX} y2={retSvg.H} stroke="#EF4444" strokeWidth="2" strokeDasharray="6 6" />
                      {activeIdx !== null && retention.length > 1 ? (
                        <line
                          x1={
                            isPlayingPreview
                              ? (playSec / Math.max(1, maxDur)) * retSvg.W
                              : (activeIdx / (retention.length - 1)) * retSvg.W
                          }
                          y1={0}
                          x2={
                            isPlayingPreview
                              ? (playSec / Math.max(1, maxDur)) * retSvg.W
                              : (activeIdx / (retention.length - 1)) * retSvg.W
                          }
                          y2={retSvg.H}
                          stroke={isPlayingPreview ? '#38BDF8' : '#FFFFFF'}
                          strokeWidth="2.5"
                          strokeDasharray={isPlayingPreview ? undefined : '5 5'}
                        />
                      ) : null}
                    </svg>

                    {activePoint && activeIdx !== null ? (
                      <div
                        style={{
                          position: 'absolute',
                          top: isPlayingPreview ? 12 : '40%',
                          left: isPlayingPreview
                            ? 14
                            : `${Math.min(72, Math.max(6, (activeIdx / Math.max(1, retention.length - 1)) * 100 + 2))}%`,
                          backgroundColor: 'rgba(15, 23, 42, 0.92)',
                          border: `1px solid ${isPlayingPreview ? '#38BDF8' : 'rgba(255,255,255,0.22)'}`,
                          borderRadius: 10,
                          padding: '10px 14px',
                          color: '#FFFFFF',
                          fontSize: 12.5,
                          lineHeight: 1.55,
                          pointerEvents: 'none',
                          boxShadow: '0 10px 28px rgba(0,0,0,0.45)',
                        }}
                      >
                        <div style={{ fontWeight: 800 }}>{fmtInt(activePoint.viewers)} Visualizações</div>
                        <div style={{ color: '#4ADE80', fontWeight: 700 }}>{fmtPct(activePoint.pct)} de Retenção</div>
                        <div style={{ color: '#CBD5E1' }}>
                          Tempo: {fmtSec(isPlayingPreview ? playSec : activePoint.sec)}{' '}
                          {isPlayingPreview ? '· 🔊 Tocando' : '· Clique p/ ouvir'}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
                  {[0, 0.25, 0.5, 0.75, 1].map((k) => (
                    <Text key={k} style={st.axisLabel}>
                      {fmtSec(Math.round(maxDur * k))}
                    </Text>
                  ))}
                </View>
              </View>

              {renderKpiGrid()}
            </>
          ) : null}

          {subTab === 'speed' ? renderSpeedTest() : null}
          {subTab === 'ads' ? renderBreakdown(data?.by_ad || [], 'Performance por Criativo (utm_content)', true, true) : null}
          {subTab === 'campaigns' ? renderBreakdown(data?.by_campaign || [], 'Performance por Campanha (utm_campaign)', true) : null}
          {subTab === 'adsets' ? renderBreakdown(data?.by_adset || [], 'Performance por Conjunto de Anúncios (utm_term)', true) : null}

          {subTab === 'summary' ? (
            <>
              {renderKpiGrid()}
              <View style={st.box}>
                <View style={st.boxHeader}>
                  <Text style={st.boxTitle}>Evolução Diária</Text>
                  <View style={st.chipGroup}>
                    {DAILY_METRICS.map(([m, label]) => (
                      <TouchableOpacity key={m} onPress={() => setDailyMetric(m)} style={[st.chip, dailyMetric === m && st.chipOn]}>
                        <Text style={[st.chipText, dailyMetric === m && st.chipTextOn]}>{label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                {dailySvg.rows.length === 0 ? (
                  <Text style={st.empty}>Ainda não há eventos registrados neste período.</Text>
                ) : Platform.OS === 'web' ? (
                  <div style={{ width: '100%', height: 245, position: 'relative', backgroundColor: '#FAFBFC', border: '1px solid #E2E8F0', borderRadius: 12, padding: 12 }}>
                    <svg viewBox={`0 0 ${dailySvg.W} ${dailySvg.H}`} preserveAspectRatio="none" style={{ width: '100%', height: 205 }}>
                      {dailySvg.area ? <path d={dailySvg.area} fill="rgba(37, 99, 235, 0.12)" /> : null}
                      {dailySvg.line ? <path d={dailySvg.line} fill="none" stroke="#2563EB" strokeWidth="3" /> : null}
                    </svg>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                      <Text style={st.axisLabel}>{dailySvg.rows[0]?.day}</Text>
                      <Text style={st.axisLabel}>
                        Pico: {dailyMetric === 'revenue_brl' ? fmtBrl(dailySvg.maxVal) : fmtInt(dailySvg.maxVal)} · {dailySvg.rows[dailySvg.rows.length - 1]?.day}
                      </Text>
                    </View>
                  </div>
                ) : null}
              </View>
            </>
          ) : null}

          {subTab === 'countries' ? renderBreakdown(data?.by_country || [], 'Retenção e Play Rate por País') : null}
          {subTab === 'devices' ? renderBreakdown(data?.by_device || [], 'Retenção e Play Rate por Dispositivo') : null}
          {subTab === 'browsers' ? renderBreakdown(data?.by_browser || [], 'Retenção e Play Rate por Navegador / App') : null}
          {subTab === 'sources' ? renderBreakdown(data?.by_source || [], 'Retenção e Play Rate por Origem do Tráfego (UTM)') : null}
        </>
      )}
    </View>
  );
};

const st = StyleSheet.create({
  filterCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 12,
    ...CARD_SHADOW,
  },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, alignItems: 'center', justifyContent: 'space-between' },
  filterSection: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, flexShrink: 1, minWidth: 0 },
  filterLabel: { color: '#94A3B8', fontSize: 10.5, fontWeight: '700', letterSpacing: 0.7, fontFamily: SANS },
  filterDivider: { height: 1, backgroundColor: '#F1F5F9' },
  chipGroup: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, flexShrink: 1, minWidth: 0 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: 999,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipOn: { backgroundColor: '#0F172A', borderColor: '#0F172A' },
  chipText: { color: '#475569', fontSize: 12.5, fontWeight: '600', fontFamily: SANS },
  chipTextOn: { color: '#FFFFFF', fontWeight: '700' },
  activeFilterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  actionBtn: {
    paddingHorizontal: 13,
    paddingVertical: 7.5,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  actionBtnText: { color: '#334155', fontSize: 12.5, fontWeight: '600', fontFamily: SANS },
  subTabBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingTop: 6,
    ...CARD_SHADOW,
  },
  subTab: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 2.5,
    borderBottomColor: 'transparent',
  },
  subTabOn: { borderBottomColor: '#2563EB' },
  subTabText: { color: '#64748B', fontSize: 13, fontWeight: '600', fontFamily: SANS },
  subTabTextOn: { color: '#2563EB', fontWeight: '700' },
  box: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 20,
    gap: 10,
    ...CARD_SHADOW,
  },
  boxHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 4,
  },
  boxTitle: { color: '#0F172A', fontSize: 15.5, fontWeight: '700', letterSpacing: -0.2, fontFamily: SANS },
  boxSub: { color: '#64748B', fontSize: 12.5, fontFamily: SANS },
  diagBadge: {
    flexShrink: 1,
    maxWidth: '100%',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  statusPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  blockCard: {
    flexGrow: 1,
    minWidth: 165,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderTopWidth: 3.5,
    borderRadius: 12,
    padding: 14,
    gap: 4,
  },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  cardMobile: { minWidth: 0, flexBasis: '45%', padding: 12 },
  kpiCard: {
    flexGrow: 1,
    minWidth: 205,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 16,
    gap: 6,
    ...CARD_SHADOW,
  },
  kpiCardActive: { borderColor: '#2563EB', backgroundColor: '#EFF6FF' },
  kpiVal: { fontSize: 25, fontWeight: '800', fontFamily: MONO },
  kpiLabel: { color: '#64748B', fontSize: 12, fontWeight: '600', fontFamily: SANS },
  axisLabel: { color: '#64748B', fontSize: 11.5, fontFamily: MONO },
  empty: { color: '#64748B', fontSize: 13, paddingVertical: 18, fontFamily: SANS },
  tableWrap: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, overflow: 'hidden' },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 8,
  },
  tableHead: { backgroundColor: '#F8FAFC', borderBottomColor: '#E2E8F0', paddingVertical: 10 },
  th: { flex: 1, color: '#64748B', fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4, fontFamily: SANS },
  td: { flex: 1, color: '#334155', fontSize: 13, fontFamily: SANS },
  tdMono: { flex: 1, color: '#334155', fontSize: 12.5, fontFamily: MONO },
});
