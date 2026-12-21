import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Colors, Fonts } from '../theme/colors';
import { SubscriptionService } from '../services/supabase';

type Range = 'today' | 'yesterday' | '7d' | '30d' | 'all' | 'custom';
type LangFilter = 'all' | 'pt' | 'it';
type PageFilter = 'all' | 'vsl' | 'lp';
type SubTab = 'retention' | 'ads' | 'campaigns' | 'adsets' | 'summary' | 'countries' | 'devices' | 'browsers' | 'sources';
type DailyMetric = 'plays' | 'unique_plays' | 'views' | 'unique_views' | 'cta_clicks' | 'sales' | 'revenue_brl';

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
  daily: DailyRow[];
  by_ad?: BreakdownRow[];
  by_campaign?: BreakdownRow[];
  by_adset?: BreakdownRow[];
  by_country: BreakdownRow[];
  by_device: BreakdownRow[];
  by_browser: BreakdownRow[];
  by_source: BreakdownRow[];
}

const VSL_CDN = 'https://beqonvotausteldwvhyz.supabase.co/storage/v1/object/public/vsl';

const RANGES: Array<[Range, string]> = [
  ['today', 'Hoje'],
  ['yesterday', 'Ontem'],
  ['7d', '7 dias'],
  ['30d', '30 dias'],
  ['all', 'Tudo'],
  ['custom', '📅 Personalizar'],
];

const LANGS: Array<[LangFilter, string]> = [
  ['all', 'Todos os idiomas'],
  ['pt', '🇧🇷 Português'],
  ['it', '🇮🇹 Italiano'],
];

const PAGES: Array<[PageFilter, string]> = [
  ['all', 'Todas as páginas'],
  ['vsl', 'Só /vsl (fechada)'],
  ['lp', 'Só /lp (aberta)'],
];

const SUBTABS: Array<[SubTab, string]> = [
  ['retention', 'Retenção Geral'],
  ['ads', 'Criativos (Anúncios)'],
  ['campaigns', 'Campanhas'],
  ['adsets', 'Conjuntos'],
  ['summary', 'Resumo & Evolução'],
  ['countries', 'Países'],
  ['devices', 'Dispositivos'],
  ['browsers', 'Navegadores'],
  ['sources', 'Origem'],
];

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
  const [subTab, setSubTab] = useState<SubTab>('retention');
  const [dailyMetric, setDailyMetric] = useState<DailyMetric>('plays');

  const [data, setData] = useState<VslData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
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
      const params: Record<string, string> = { mode: 'vsl', range, lang, page, ad: selectedAd };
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
            ? 'Rode a migration supabase/migrations/20261221_vsl_analytics_v2.sql no SQL Editor do Supabase para ativar Criativos, Vendas e RPV.'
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
  }, [range, appliedCustom, lang, page, selectedAd]);

  useEffect(() => {
    load();
  }, [load]);

  const retention = useMemo(() => data?.retention || [], [data]);
  const videoSrc = lang === 'it' ? `${VSL_CDN}/it.mp4` : `${VSL_CDN}/pt.mp4`;
  const pitchSec = lang === 'it' ? 367 : 343;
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

  // Farol de Diagnóstico Automático por Bloco (Gancho -> Lead -> Mecanismo -> Pitch)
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
    if (s.unique_views >= 20) {
      if (s.play_rate < 45) diag = '⚠ Gargalo no Play Rate (<45%): teste nova Headline ou botão de Play para gerar mais cliques no vídeo.';
      else if (p15 < 55) diag = '⚠ Queda forte nos primeiros 15s: o gancho inicial precisa prender mais atenção.';
      else if (p60 < 30) diag = '⚠ Queda na Lead (15s–60s): reforce a dor emocional e a promessa do estudo.';
      else if (pPitch < 12) diag = '⚠ Queda no Mecanismo (1m–5m): acelere o ritmo visual ou encurte explicações antes do preço.';
      else if (b.pitch >= 10 && (s.sales || 0) === 0) diag = '⚠ Chegam no Pitch mas não compram: revise oferta, ancoragem de preço ou fricção no checkout.';
      else diag = '✅ Funil saudável! Todos os blocos dentro ou acima dos benchmarks de VSL.';
    }

    return (
      <View style={st.box}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          <Text style={st.boxTitle}>Funil por Bloco & Farol de Diagnóstico</Text>
          <Text style={{ color: '#9CA3AF', fontSize: 12, fontFamily: Fonts.body }}>{diag}</Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {steps.map((it) => {
            const color = b.play === 0 && it.title !== 'Play Rate'
              ? Colors.textMuted
              : it.pct >= it.good
                ? '#10B981'
                : it.pct >= it.warn
                  ? '#F59E0B'
                  : '#E61E2A';
            return (
              <View key={it.title} style={[st.blockCard, { borderTopColor: color }]}>
                <Text style={{ color: Colors.textSecondary, fontSize: 11.5, fontWeight: '700', fontFamily: Fonts.body }}>{it.title}</Text>
                <Text style={{ color, fontSize: 22, fontWeight: '900', fontFamily: Fonts.body }}>{fmtPct(it.pct)}</Text>
                <Text style={{ color: Colors.textMuted, fontSize: 11, fontFamily: Fonts.body }}>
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
        { label: 'Visualizações', val: fmtInt(s?.views), accent: Colors.textPrimary, metric: 'views' as DailyMetric },
        { label: 'Visualizações Únicas', val: fmtInt(s?.unique_views), accent: Colors.textPrimary, metric: 'unique_views' as DailyMetric },
        { label: 'Plays', val: fmtInt(s?.plays), accent: '#38BDF8', metric: 'plays' as DailyMetric },
        { label: 'Plays Únicos', val: fmtInt(s?.unique_plays), accent: '#38BDF8', metric: 'unique_plays' as DailyMetric },
        { label: 'Play Rate', val: fmtPct(s?.play_rate), accent: '#10B981' },
        { label: 'Retenção ao Pitch', val: fmtPct(s?.pitch_retention), accent: '#E61E2A' },
        { label: 'Engajamento Médio', val: fmtPct(s?.engagement_pct), accent: '#F59E0B' },
        { label: 'Cliques no Botão', val: fmtInt(s?.cta_clicks), accent: '#10B981', metric: 'cta_clicks' as DailyMetric },
        { label: 'Vendas (Stripe)', val: fmtInt(s?.sales || 0), accent: '#22C55E', metric: 'sales' as DailyMetric },
        { label: 'Conversão (Vendas ÷ Plays)', val: fmtPct(s?.conv_rate || 0), accent: '#22C55E' },
        { label: 'Receita Gerada', val: fmtBrl(s?.revenue_brl || 0), accent: '#22C55E', metric: 'revenue_brl' as DailyMetric },
        { label: 'RPV (Receita / View)', val: fmtBrl(s?.rpv || 0), accent: '#F59E0B' },
      ].map((card) => {
        const isSelected = subTab === 'summary' && card.metric && dailyMetric === card.metric;
        return (
          <TouchableOpacity
            key={card.label}
            activeOpacity={card.metric ? 0.8 : 1}
            onPress={() => {
              if (card.metric) setDailyMetric(card.metric);
            }}
            style={[st.kpiCard, isSelected && st.kpiCardActive]}
          >
            <Text style={[st.kpiVal, { color: card.accent }]}>{card.val}</Text>
            <Text style={st.kpiLabel}>{card.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  const renderBreakdown = (rows: BreakdownRow[], title: string, showRevenue = false, clickableAd = false) => (
    <View style={st.box}>
      <Text style={st.boxTitle}>{title}</Text>
      {clickableAd ? (
        <Text style={{ color: Colors.textMuted, fontSize: 12, marginBottom: 10, fontFamily: Fonts.body }}>
          Clique em qualquer criativo abaixo para filtrar a Curva de Retenção só para aquele anúncio.
        </Text>
      ) : null}
      {rows.length === 0 ? (
        <Text style={st.empty}>Sem dados neste período ainda.</Text>
      ) : (
        <View style={{ gap: 8 }}>
          <View style={[st.tableRow, st.tableHead]}>
            <Text style={[st.th, { flex: 1.8 }]}>Nome</Text>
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
                <Text style={[st.td, { flex: 1.8, fontWeight: '700', color: clickableAd ? '#38BDF8' : Colors.textPrimary }]} numberOfLines={1}>
                  {r.label}
                </Text>
                <Text style={st.td}>{fmtInt(r.views)}</Text>
                <Text style={[st.td, { color: '#38BDF8', fontWeight: '700' }]}>{fmtInt(r.plays)}</Text>
                <Text style={[st.td, { color: '#10B981', fontWeight: '700' }]}>{fmtPct(pr)}</Text>
                <Text style={[st.td, { color: '#E61E2A', fontWeight: '700' }]}>{fmtPct(pit)}</Text>
                <Text style={st.td}>{fmtInt(r.cta_clicks)}</Text>
                {showRevenue ? (
                  <>
                    <Text style={[st.td, { color: '#22C55E', fontWeight: '800' }]}>{fmtInt(r.sales || 0)}</Text>
                    <Text style={[st.td, { color: '#22C55E', fontWeight: '700' }]}>{fmtBrl(r.revenue_brl || 0)}</Text>
                    <Text style={[st.td, { color: '#F59E0B', fontWeight: '700' }]}>{fmtBrl(rpv)}</Text>
                  </>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );

  return (
    <View style={{ gap: 16 }}>
      {/* Filtros (Período + Personalizar Datas + Idioma + Página + Criativo ativo) */}
      <View style={st.filterRow}>
        <View style={st.chipGroup}>
          {RANGES.map(([id, label]) => (
            <TouchableOpacity key={id} onPress={() => setRange(id)} style={[st.chip, range === id && st.chipOn]}>
              <Text style={[st.chipText, range === id && st.chipTextOn]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={st.chipGroup}>
          {LANGS.map(([id, label]) => (
            <TouchableOpacity key={id} onPress={() => setLang(id)} style={[st.chip, lang === id && st.chipOn]}>
              <Text style={[st.chipText, lang === id && st.chipTextOn]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={st.chipGroup}>
          {PAGES.map(([id, label]) => (
            <TouchableOpacity key={id} onPress={() => setPage(id)} style={[st.chip, page === id && st.chipOn]}>
              <Text style={[st.chipText, page === id && st.chipTextOn]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity onPress={load} style={st.actionBtn}>
            <Text style={st.actionBtnText}>↻ Atualizar</Text>
          </TouchableOpacity>
          {Platform.OS === 'web' && data ? (
            <TouchableOpacity onPress={downloadCsv} style={st.actionBtn}>
              <Text style={st.actionBtnText}>↓ Baixar CSV</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Seletor de datas personalizadas quando "Personalizar" estiver ativo */}
      {range === 'custom' && Platform.OS === 'web' ? (
        <View style={[st.box, { padding: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }]}>
          <Text style={{ color: Colors.textSecondary, fontSize: 12.5, fontWeight: '700' }}>De:</Text>
          <input
            type="date"
            value={customFrom}
            onChange={(e) => setCustomFrom(e.target.value)}
            style={{
              backgroundColor: '#1B1B24',
              color: '#FFFFFF',
              border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: 8,
              padding: '6px 10px',
              fontSize: 13,
            }}
          />
          <Text style={{ color: Colors.textSecondary, fontSize: 12.5, fontWeight: '700' }}>Até:</Text>
          <input
            type="date"
            value={customTo}
            onChange={(e) => setCustomTo(e.target.value)}
            style={{
              backgroundColor: '#1B1B24',
              color: '#FFFFFF',
              border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: 8,
              padding: '6px 10px',
              fontSize: 13,
            }}
          />
          <TouchableOpacity
            onPress={() => setAppliedCustom({ from: customFrom, to: customTo })}
            style={[st.actionBtn, { backgroundColor: '#E61E2A', borderColor: '#E61E2A' }]}
          >
            <Text style={st.actionBtnText}>Aplicar período</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Pill quando um criativo específico está filtrado */}
      {selectedAd !== 'all' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={[st.chip, st.chipOn, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
            <Text style={st.chipTextOn}>🎯 Filtrando Criativo: {selectedAd}</Text>
            <TouchableOpacity onPress={() => setSelectedAd('all')}>
              <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 13 }}>✕</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {/* Sub-abas estilo VTurb Pro */}
      <View style={st.subTabRow}>
        {SUBTABS.map(([id, label]) => (
          <TouchableOpacity key={id} onPress={() => setSubTab(id)} style={[st.subTab, subTab === id && st.subTabOn]}>
            <Text style={[st.subTabText, subTab === id && st.subTabTextOn]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={{ padding: 40, alignItems: 'center' }}>
          <ActivityIndicator color="#E61E2A" />
        </View>
      ) : error ? (
        <View style={[st.box, { borderColor: 'rgba(230,30,42,0.5)' }]}>
          <Text style={{ color: '#FCA5A5', fontSize: 14, lineHeight: 20, fontFamily: Fonts.body }}>{error}</Text>
        </View>
      ) : (
        <>
          {subTab === 'retention' ? (
            <>
              {renderBlockFunnel()}
              <View style={st.box}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                  <Text style={st.boxTitle}>Curva de Retenção Geral (clique em qualquer ponto para assistir com som)</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Text style={{ color: Colors.textMuted, fontSize: 12, fontFamily: Fonts.body }}>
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
                        <Text style={st.actionBtnText}>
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
                      height: 360,
                      borderRadius: 16,
                      overflow: 'hidden',
                      backgroundColor: '#050507',
                      border: isPlayingPreview ? '1px solid rgba(56,189,248,0.55)' : '1px solid rgba(255,255,255,0.1)',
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
                        opacity: isPlayingPreview ? 0.78 : 0.42,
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
                          borderTop: '1px solid rgba(255,255,255,0.08)',
                          pointerEvents: 'none',
                        }}
                      >
                        <span style={{ fontSize: 11, color: '#9CA3AF', paddingLeft: 8, fontFamily: 'monospace' }}>{v}%</span>
                      </div>
                    ))}

                    <svg
                      viewBox={`0 0 ${retSvg.W} ${retSvg.H}`}
                      preserveAspectRatio="none"
                      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
                    >
                      {retSvg.area ? <path d={retSvg.area} fill="rgba(34, 197, 94, 0.24)" /> : null}
                      {retSvg.line ? <path d={retSvg.line} fill="none" stroke="#22C55E" strokeWidth="3" /> : null}
                      <line x1={retSvg.pitchX} y1={0} x2={retSvg.pitchX} y2={retSvg.H} stroke="#E61E2A" strokeWidth="2" strokeDasharray="6 6" />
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
                          top: isPlayingPreview ? 12 : '42%',
                          left: isPlayingPreview
                            ? 14
                            : `${Math.min(72, Math.max(6, (activeIdx / Math.max(1, retention.length - 1)) * 100 + 2))}%`,
                          backgroundColor: 'rgba(10, 10, 14, 0.92)',
                          border: `1px solid ${isPlayingPreview ? 'rgba(56,189,248,0.55)' : 'rgba(255,255,255,0.22)'}`,
                          borderRadius: 10,
                          padding: '10px 14px',
                          color: '#FFFFFF',
                          fontSize: 13,
                          lineHeight: 1.5,
                          pointerEvents: 'none',
                          boxShadow: '0 10px 28px rgba(0,0,0,0.65)',
                        }}
                      >
                        <div style={{ fontWeight: 800 }}>{fmtInt(activePoint.viewers)} Visualizações</div>
                        <div style={{ color: '#22C55E', fontWeight: 700 }}>{fmtPct(activePoint.pct)} de Retenção</div>
                        <div style={{ color: '#9CA3AF' }}>
                          Tempo: {fmtSec(isPlayingPreview ? playSec : activePoint.sec)}{' '}
                          {isPlayingPreview ? '· 🔊 Tocando' : '· Clique p/ ouvir'}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                  {[0, 0.25, 0.5, 0.75, 1].map((k) => (
                    <Text key={k} style={{ color: Colors.textMuted, fontSize: 11.5, fontFamily: Fonts.body }}>
                      {fmtSec(Math.round(maxDur * k))}
                    </Text>
                  ))}
                </View>
              </View>

              {renderKpiGrid()}
            </>
          ) : null}

          {subTab === 'ads' ? renderBreakdown(data?.by_ad || [], 'Performance por Criativo (Anúncio / utm_content)', true, true) : null}
          {subTab === 'campaigns' ? renderBreakdown(data?.by_campaign || [], 'Performance por Campanha (utm_campaign)', true) : null}
          {subTab === 'adsets' ? renderBreakdown(data?.by_adset || [], 'Performance por Conjunto de Anúncios (utm_term)', true) : null}

          {subTab === 'summary' ? (
            <>
              {renderKpiGrid()}
              <View style={st.box}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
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
                  <div style={{ width: '100%', height: 240, position: 'relative' }}>
                    <svg viewBox={`0 0 ${dailySvg.W} ${dailySvg.H}`} preserveAspectRatio="none" style={{ width: '100%', height: '100%' }}>
                      {dailySvg.area ? <path d={dailySvg.area} fill="rgba(56, 189, 248, 0.16)" /> : null}
                      {dailySvg.line ? <path d={dailySvg.line} fill="none" stroke="#38BDF8" strokeWidth="3" /> : null}
                    </svg>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                      <Text style={{ color: Colors.textMuted, fontSize: 11 }}>{dailySvg.rows[0]?.day}</Text>
                      <Text style={{ color: Colors.textMuted, fontSize: 11 }}>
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
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' },
  chipGroup: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#16161C',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  chipOn: { backgroundColor: 'rgba(230,30,42,0.18)', borderColor: '#E61E2A' },
  chipText: { color: Colors.textSecondary, fontSize: 12, fontWeight: '600', fontFamily: Fonts.body },
  chipTextOn: { color: '#FFFFFF', fontWeight: '800' },
  actionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#1C1C24',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  actionBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', fontFamily: Fonts.body },
  subTabRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
    paddingBottom: 8,
  },
  subTab: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 8 },
  subTabOn: { backgroundColor: 'rgba(56, 189, 248, 0.14)', borderBottomWidth: 2, borderBottomColor: '#38BDF8' },
  subTabText: { color: Colors.textSecondary, fontSize: 12.5, fontWeight: '600', fontFamily: Fonts.body },
  subTabTextOn: { color: '#38BDF8', fontWeight: '800' },
  blockCard: {
    flexGrow: 1,
    minWidth: 145,
    backgroundColor: '#0E0E14',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderTopWidth: 3,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  kpiCard: {
    flexGrow: 1,
    minWidth: 175,
    backgroundColor: '#121218',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 14,
    padding: 15,
    gap: 6,
  },
  kpiCardActive: { borderColor: '#E61E2A', backgroundColor: 'rgba(230,30,42,0.08)' },
  kpiVal: { fontSize: 25, fontWeight: '900', fontFamily: Fonts.body },
  kpiLabel: { color: Colors.textSecondary, fontSize: 12, fontWeight: '600', fontFamily: Fonts.body },
  box: {
    backgroundColor: '#121218',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 16,
    padding: 18,
  },
  boxTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', marginBottom: 8, fontFamily: Fonts.body },
  empty: { color: Colors.textMuted, fontSize: 13, paddingVertical: 16, fontFamily: Fonts.body },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
    gap: 6,
  },
  tableHead: { borderBottomColor: 'rgba(255,255,255,0.16)', paddingBottom: 10 },
  th: { flex: 1, color: Colors.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', fontFamily: Fonts.body },
  td: { flex: 1, color: Colors.textSecondary, fontSize: 12.5, fontFamily: Fonts.body },
});
