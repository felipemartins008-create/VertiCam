import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Fonts } from '../theme/colors';
import { SubscriptionService } from '../services/supabase';

/**
 * Painel de Tráfego (/admin → Tráfego): gasto do Meta Ads (Marketing API, no servidor)
 * cruzado com as visitas, checkouts e vendas que o nosso rastreamento atribui a cada anúncio.
 */

type Range = 'today' | 'yesterday' | '7d' | '30d' | 'all';
type Level = 'campaign' | 'adset' | 'ad';

interface AdRow {
  ad_id: string;
  ad_name: string;
  adset_id: string;
  adset_name: string;
  campaign_id: string;
  campaign_name: string;
  status: string | null;
  spend: number;
  spend_brl: number;
  impressions: number;
  reach: number;
  link_clicks: number;
  landing_page_views: number;
  visitors: number;
  offer_views: number;
  checkouts: number;
  new_sales: number;
  new_revenue_brl: number;
  refunds: number;
}

interface FunnelRow {
  funnel: 'vsl' | 'lp';
  visitors: number;
  offer_views: number;
  checkouts: number;
  new_sales: number;
  new_revenue_brl: number;
}

interface DailyRow {
  day: string;
  visitors: number;
  checkouts: number;
  new_sales: number;
  new_revenue_brl: number;
  spend_brl: number;
}

interface TrafficData {
  since: string;
  until: string;
  meta: {
    connected: boolean;
    error: string | null;
    currency: string | null;
    fx_rate: number;
    fx_source: string | null;
    source?: 'api' | 'sync';
    synced_at?: string | null;
    account_name: string | null;
    account_id: string;
  };
  ads: AdRow[];
  other: { visitors: number; offer_views: number; checkouts: number; new_sales: number; new_revenue_brl: number };
  by_funnel: FunnelRow[];
  daily: DailyRow[];
}

interface Agg {
  key: string;
  name: string;
  sub?: string;
  status?: string | null;
  spend: number;
  spend_brl: number;
  impressions: number;
  link_clicks: number;
  visitors: number;
  offer_views: number;
  checkouts: number;
  new_sales: number;
  new_revenue_brl: number;
}

const SANS =
  Platform.OS === 'web' ? 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' : Fonts.body;
const MONO = Platform.OS === 'web' ? '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace' : Fonts.mono;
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
];
const LEVELS: Array<[Level, string]> = [
  ['campaign', 'Campanhas'],
  ['adset', 'Conjuntos'],
  ['ad', 'Anúncios'],
];

const brl = (v: number) =>
  `R$ ${(Number.isFinite(v) ? v : 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const money = (v: number, cur: string | null) =>
  cur && cur !== 'BRL'
    ? `${cur === 'USD' ? 'US$' : cur} ${(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : brl(v);
const int = (v: number) => (Number.isFinite(v) ? Math.round(v) : 0).toLocaleString('pt-BR');
const pct = (num: number, den: number) => (den > 0 ? `${((num / den) * 100).toFixed(1).replace('.', ',')}%` : '—');
const ratio = (num: number, den: number) => (den > 0 ? num / den : 0);
const costPer = (spend: number, count: number) => (count > 0 ? brl(spend / count) : '—');
const roasText = (rev: number, spend: number) => (spend > 0 ? `${(rev / spend).toFixed(2).replace('.', ',')}x` : '—');

function aggregate(ads: AdRow[], level: Level): Agg[] {
  const map = new Map<string, Agg>();
  for (const a of ads) {
    const key = level === 'campaign' ? a.campaign_id : level === 'adset' ? a.adset_id : a.ad_id;
    const name = level === 'campaign' ? a.campaign_name : level === 'adset' ? a.adset_name : a.ad_name;
    const sub = level === 'ad' ? a.adset_name : level === 'adset' ? a.campaign_name : undefined;
    const cur =
      map.get(key) ||
      ({
        key,
        name,
        sub,
        status: level === 'ad' ? a.status : undefined,
        spend: 0,
        spend_brl: 0,
        impressions: 0,
        link_clicks: 0,
        visitors: 0,
        offer_views: 0,
        checkouts: 0,
        new_sales: 0,
        new_revenue_brl: 0,
      } as Agg);
    cur.spend += a.spend;
    cur.spend_brl += a.spend_brl;
    cur.impressions += a.impressions;
    cur.link_clicks += a.link_clicks;
    cur.visitors += a.visitors;
    cur.offer_views += a.offer_views;
    cur.checkouts += a.checkouts;
    cur.new_sales += a.new_sales;
    cur.new_revenue_brl += a.new_revenue_brl;
    map.set(key, cur);
  }
  return [...map.values()].sort((x, y) => y.spend_brl - x.spend_brl || y.visitors - x.visitors);
}

const Chip: React.FC<{ label: string; active: boolean; onPress: () => void }> = ({ label, active, onPress }) => (
  <TouchableOpacity onPress={onPress} activeOpacity={0.85} style={[st.chip, active && st.chipOn]}>
    <Text style={[st.chipText, active && st.chipTextOn]}>{label}</Text>
  </TouchableOpacity>
);

const Kpi: React.FC<{ label: string; value: string; hint?: string; tone?: 'good' | 'bad' | 'neutral' }> = ({
  label,
  value,
  hint,
  tone = 'neutral',
}) => {
  const isMobile = useWindowDimensions().width < 640;
  return (
  <View style={[st.kpi, isMobile && st.kpiMobile]}>
    <Text style={st.kpiLabel}>{label}</Text>
    <Text style={[st.kpiValue, isMobile && { fontSize: 18 }, tone === 'good' && { color: '#059669' }, tone === 'bad' && { color: '#DC2626' }]}>
      {value}
    </Text>
    {hint ? <Text style={st.kpiHint}>{hint}</Text> : null}
  </View>
  );
};

export const TrafficPanel: React.FC = () => {
  const isMobile = useWindowDimensions().width < 640;
  const [range, setRange] = useState<Range>('7d');
  const [level, setLevel] = useState<Level>('ad');
  const [data, setData] = useState<TrafficData | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(async () => {
    setState('loading');
    try {
      const token = await SubscriptionService.getAccessToken();
      const res = await fetch(`/api/admin-metrics?mode=traffic&range=${range}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) return setState('error');
      setData(await res.json());
      setState('ready');
    } catch {
      setState('error');
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  const totals = useMemo(() => {
    const ads = (data && data.ads) || [];
    const o = (data && data.other) || { visitors: 0, offer_views: 0, checkouts: 0, new_sales: 0, new_revenue_brl: 0 };
    const t = {
      spend: 0,
      spend_brl: 0,
      impressions: 0,
      reach: 0,
      link_clicks: 0,
      visitors: o.visitors,
      offer_views: o.offer_views,
      checkouts: o.checkouts,
      new_sales: o.new_sales,
      new_revenue_brl: o.new_revenue_brl,
    };
    for (const a of ads) {
      t.spend += a.spend;
      t.spend_brl += a.spend_brl;
      t.impressions += a.impressions;
      t.reach += a.reach;
      t.link_clicks += a.link_clicks;
      t.visitors += a.visitors;
      t.offer_views += a.offer_views;
      t.checkouts += a.checkouts;
      t.new_sales += a.new_sales;
      t.new_revenue_brl += a.new_revenue_brl;
    }
    return t;
  }, [data]);

  const rows = useMemo(() => aggregate((data && data.ads) || [], level), [data, level]);
  const funnels = (data && data.by_funnel) || [];
  const funnelVisitors = funnels.reduce((s, f) => s + (f.visitors || 0), 0);
  const daily = ((data && data.daily) || []).slice(-30);
  const maxDay = Math.max(1, ...daily.map((d) => Math.max(d.spend_brl || 0, d.new_revenue_brl || 0)));
  const meta = data && data.meta;
  const cur = (meta && meta.currency) || 'BRL';
  const roas = ratio(totals.new_revenue_brl, totals.spend_brl);

  return (
    <View style={{ gap: 16 }}>
      <View style={[st.filterCard, isMobile && { padding: 12 }]}>
        <View style={st.filterRow}>
          <View style={st.chipGroup}>
            {RANGES.map(([id, label]) => (
              <Chip key={id} label={label} active={range === id} onPress={() => setRange(id)} />
            ))}
          </View>
          <TouchableOpacity onPress={load} style={st.actionBtn} activeOpacity={0.8}>
            <Text style={st.actionBtnText}>↻ Atualizar</Text>
          </TouchableOpacity>
        </View>
        {meta && meta.connected ? (
          <Text style={st.muted}>
            Meta Ads · {meta.account_name || `conta ${meta.account_id}`} · {data!.since === data!.until ? data!.since : `${data!.since} a ${data!.until}`}
            {cur !== 'BRL' ? ` · gasto em ${cur} convertido a R$ ${meta.fx_rate.toFixed(2).replace('.', ',')}` : ''}
          </Text>
        ) : null}
        {meta && meta.connected && meta.source === 'sync' && meta.synced_at ? (
          <Text style={[st.muted, { color: '#B45309' }]}>
            Gasto atualizado em {new Date(meta.synced_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
            {' '}· sincroniza sozinho de hora em hora (peça "atualiza o tráfego" ao Claude para atualizar na hora)
          </Text>
        ) : null}
      </View>

      {state === 'loading' && !data ? (
        <View style={[st.box, isMobile && st.boxMobile]}>
          <ActivityIndicator color="#2563EB" />
        </View>
      ) : null}

      {state === 'error' ? (
        <View style={[st.box, isMobile && st.boxMobile]}>
          <Text style={st.boxTitle}>Não foi possível carregar o tráfego.</Text>
          <Text style={st.muted}>Toque em Atualizar para tentar de novo.</Text>
        </View>
      ) : null}

      {meta && !meta.connected ? (
        <View style={[st.box, isMobile && st.boxMobile, { borderColor: '#FDE68A', backgroundColor: '#FFFBEB' }]}>
          <Text style={st.boxTitle}>Meta Ads ainda não conectado ao painel</Text>
          <Text style={st.muted}>
            {meta.error === 'missing_token'
              ? 'Falta a chave de leitura do Meta (META_ADS_TOKEN) na Vercel. Sem ela, o painel mostra só visitas, checkouts e vendas do tráfego pago, sem o gasto.'
              : `O Meta recusou a leitura: ${meta.error}`}
          </Text>
        </View>
      ) : null}

      {data ? (
        <>
          <View style={st.kpiGrid}>
            <Kpi
              label="Gasto"
              value={brl(totals.spend_brl)}
              hint={cur !== 'BRL' && totals.spend > 0 ? money(totals.spend, cur) : undefined}
            />
            <Kpi label="Receita (vendas novas)" value={brl(totals.new_revenue_brl)} />
            <Kpi
              label="ROAS"
              value={roasText(totals.new_revenue_brl, totals.spend_brl)}
              hint="receita ÷ gasto"
              tone={totals.spend_brl > 0 ? (roas >= 1 ? 'good' : 'bad') : 'neutral'}
            />
            <Kpi label="Vendas" value={int(totals.new_sales)} />
            <Kpi label="Custo por venda" value={costPer(totals.spend_brl, totals.new_sales)} />
            <Kpi label="Checkouts" value={int(totals.checkouts)} hint={`custo ${costPer(totals.spend_brl, totals.checkouts)}`} />
            <Kpi label="Visitas na página" value={int(totals.visitors)} hint={`custo ${costPer(totals.spend_brl, totals.visitors)}`} />
            <Kpi label="Cliques no link" value={int(totals.link_clicks)} hint={`CPC ${costPer(totals.spend_brl, totals.link_clicks)}`} />
            <Kpi label="CTR" value={pct(totals.link_clicks, totals.impressions)} hint="cliques ÷ impressões" />
            <Kpi
              label="CPM"
              value={totals.impressions > 0 ? brl((totals.spend_brl / totals.impressions) * 1000) : '—'}
              hint={`${int(totals.impressions)} impressões`}
            />
          </View>

          <View style={[st.box, isMobile && st.boxMobile]}>
            <Text style={st.boxTitle}>Funil do tráfego pago</Text>
            <View style={st.funnelRow}>
              {[
                ['Impressões', totals.impressions, null],
                ['Cliques', totals.link_clicks, totals.impressions],
                ['Visitas', totals.visitors, totals.link_clicks],
                ['Viram preço', totals.offer_views, totals.visitors],
                ['Checkout', totals.checkouts, totals.offer_views],
                ['Venda', totals.new_sales, totals.checkouts],
              ].map(([label, value, prev]) => (
                <View key={String(label)} style={st.funnelStep}>
                  <Text style={st.funnelValue}>{int(value as number)}</Text>
                  <Text style={st.funnelLabel}>{label as string}</Text>
                  {prev !== null ? <Text style={st.funnelPct}>{pct(value as number, prev as number)}</Text> : null}
                </View>
              ))}
            </View>
            {totals.visitors > totals.link_clicks * 1.5 && totals.link_clicks > 0 ? (
              <Text style={[st.muted, { marginTop: 10 }]}>
                As visitas passam dos cliques do Meta porque o mesmo clique pode abrir a página mais de uma vez (o Instagram
                pré-carrega e a pessoa volta pelo histórico). Para custo, use o checkout e a venda.
              </Text>
            ) : null}
          </View>

          <View style={[st.box, isMobile && st.boxMobile]}>
            <Text style={st.boxTitle}>Teste A/B no tráfego pago · VSL Fechada x Página Aberta</Text>
            <View style={st.abRow}>
              {funnels.map((f) => {
                const share = funnelVisitors > 0 ? f.visitors / funnelVisitors : 0;
                const estSpend = totals.spend_brl * share;
                return (
                  <View key={f.funnel} style={st.abCol}>
                    <Text style={st.abTitle}>{f.funnel === 'vsl' ? '🔒 VSL Fechada' : '📄 Página Aberta'}</Text>
                    <Text style={st.abLine}>
                      {int(f.visitors)} visitas · {int(f.offer_views)} viram preço ({pct(f.offer_views, f.visitors)})
                    </Text>
                    <Text style={st.abLine}>
                      {int(f.checkouts)} checkouts ({pct(f.checkouts, f.visitors)}) · {int(f.new_sales)} vendas
                    </Text>
                    <Text style={st.abBig}>{pct(f.new_sales, f.visitors)}</Text>
                    <Text style={st.muted}>visita → venda · {brl(f.new_revenue_brl)}</Text>
                    <Text style={[st.muted, { marginTop: 6 }]}>
                      Gasto estimado {brl(estSpend)} · custo por venda {costPer(estSpend, f.new_sales)}
                    </Text>
                  </View>
                );
              })}
            </View>
            <Text style={[st.muted, { marginTop: 10 }]}>
              O mesmo anúncio divide 50/50 entre as duas páginas, então o gasto de cada lado é estimado pela parte das
              visitas. Compare só depois de algumas centenas de visitas em cada lado.
            </Text>
          </View>

          <View style={[st.box, isMobile && st.boxMobile]}>
            <View style={[st.filterRow, { marginBottom: 12 }]}>
              <Text style={st.boxTitle}>Desempenho por {level === 'campaign' ? 'campanha' : level === 'adset' ? 'conjunto' : 'anúncio'}</Text>
              <View style={st.chipGroup}>
                {LEVELS.map(([id, label]) => (
                  <Chip key={id} label={label} active={level === id} onPress={() => setLevel(id)} />
                ))}
              </View>
            </View>
            {rows.length === 0 ? (
              <Text style={st.muted}>Nenhum gasto no período.</Text>
            ) : isMobile ? (
              <View style={{ gap: 10 }}>
                {rows.map((r) => {
                  const rRoas = ratio(r.new_revenue_brl, r.spend_brl);
                  const cells: Array<[string, string, object?]> = [
                    ['Gasto', brl(r.spend_brl)],
                    ['Vendas', int(r.new_sales), r.new_sales > 0 ? st.tdStrong : undefined],
                    ['Custo/venda', costPer(r.spend_brl, r.new_sales)],
                    [
                      'ROAS',
                      roasText(r.new_revenue_brl, r.spend_brl),
                      r.spend_brl > 0 ? { color: rRoas >= 1 ? '#059669' : '#DC2626', fontWeight: '700' } : undefined,
                    ],
                    ['Visitas', int(r.visitors)],
                    ['Checkouts', int(r.checkouts)],
                    ['CTR', pct(r.link_clicks, r.impressions)],
                    ['CPC', costPer(r.spend_brl, r.link_clicks)],
                  ];
                  return (
                    <View key={r.key} style={st.mCard}>
                      <Text style={st.tdName} numberOfLines={1}>
                        {r.status ? (r.status === 'ACTIVE' ? '🟢 ' : '⚪ ') : ''}
                        {r.name}
                      </Text>
                      {r.sub ? (
                        <Text style={st.tdSub} numberOfLines={1}>
                          {r.sub}
                        </Text>
                      ) : null}
                      <View style={st.mGrid}>
                        {cells.map(([label, value, extra]) => (
                          <View key={label} style={st.mCell}>
                            <Text style={st.mLabel}>{label}</Text>
                            <Text style={[st.td, extra as object]}>{value}</Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator>
                <View>
                  <View style={[st.tr, st.thRow]}>
                    {['Nome', 'Gasto', 'CPM', 'CTR', 'CPC', 'Visitas', 'Checkouts', 'Vendas', 'Receita', 'Custo/venda', 'ROAS'].map(
                      (h, i) => (
                        <Text key={h} style={[st.th, i === 0 ? st.colName : st.col]}>
                          {h}
                        </Text>
                      )
                    )}
                  </View>
                  {rows.map((r) => {
                    const rRoas = ratio(r.new_revenue_brl, r.spend_brl);
                    return (
                      <View key={r.key} style={st.tr}>
                        <View style={st.colName}>
                          <Text style={st.tdName} numberOfLines={1}>
                            {r.status ? (r.status === 'ACTIVE' ? '🟢 ' : '⚪ ') : ''}
                            {r.name}
                          </Text>
                          {r.sub ? (
                            <Text style={st.tdSub} numberOfLines={1}>
                              {r.sub}
                            </Text>
                          ) : null}
                        </View>
                        <Text style={[st.td, st.col]}>{brl(r.spend_brl)}</Text>
                        <Text style={[st.td, st.col]}>{r.impressions > 0 ? brl((r.spend_brl / r.impressions) * 1000) : '—'}</Text>
                        <Text style={[st.td, st.col]}>{pct(r.link_clicks, r.impressions)}</Text>
                        <Text style={[st.td, st.col]}>{costPer(r.spend_brl, r.link_clicks)}</Text>
                        <Text style={[st.td, st.col]}>{int(r.visitors)}</Text>
                        <Text style={[st.td, st.col]}>{int(r.checkouts)}</Text>
                        <Text style={[st.td, st.col, r.new_sales > 0 && st.tdStrong]}>{int(r.new_sales)}</Text>
                        <Text style={[st.td, st.col]}>{brl(r.new_revenue_brl)}</Text>
                        <Text style={[st.td, st.col]}>{costPer(r.spend_brl, r.new_sales)}</Text>
                        <Text
                          style={[
                            st.td,
                            st.col,
                            r.spend_brl > 0 && { color: rRoas >= 1 ? '#059669' : '#DC2626', fontWeight: '700' },
                          ]}
                        >
                          {roasText(r.new_revenue_brl, r.spend_brl)}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
            )}
            {data.other && (data.other.visitors > 0 || data.other.new_sales > 0) ? (
              <Text style={[st.muted, { marginTop: 10 }]}>
                Fora desta conta do Meta (TikTok, outra conta ou sem anúncio identificado): {int(data.other.visitors)} visitas,{' '}
                {int(data.other.checkouts)} checkouts, {int(data.other.new_sales)} vendas.
              </Text>
            ) : null}
          </View>

          {daily.length > 1 ? (
            <View style={[st.box, isMobile && st.boxMobile]}>
              <Text style={st.boxTitle}>Gasto x receita por dia</Text>
              <View style={st.legendRow}>
                <View style={[st.legendDot, { backgroundColor: '#94A3B8' }]} />
                <Text style={st.muted}>Gasto</Text>
                <View style={[st.legendDot, { backgroundColor: '#10B981', marginLeft: 12 }]} />
                <Text style={st.muted}>Receita</Text>
              </View>
              <View style={st.chart}>
                {daily.map((d) => (
                  <View key={d.day} style={st.chartDay}>
                    <View style={st.chartBars}>
                      <View style={[st.bar, { height: `${(d.spend_brl / maxDay) * 100}%`, backgroundColor: '#94A3B8' }]} />
                      <View style={[st.bar, { height: `${(d.new_revenue_brl / maxDay) * 100}%`, backgroundColor: '#10B981' }]} />
                    </View>
                    <Text style={st.chartLabel}>{d.day.slice(8, 10)}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </>
      ) : null}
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
    gap: 10,
    ...CARD_SHADOW,
  },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' },
  chipGroup: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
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
  actionBtn: {
    paddingHorizontal: 13,
    paddingVertical: 7.5,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  actionBtnText: { color: '#334155', fontSize: 12.5, fontWeight: '600', fontFamily: SANS },
  muted: { color: '#64748B', fontSize: 12.5, fontFamily: SANS, lineHeight: 18 },
  box: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 20,
    minWidth: 0,
    ...CARD_SHADOW,
  },
  boxTitle: { color: '#0F172A', fontSize: 15, fontWeight: '700', fontFamily: SANS, marginBottom: 6 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  kpi: {
    flexGrow: 1,
    flexBasis: 160,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
    gap: 4,
    ...CARD_SHADOW,
  },
  boxMobile: { padding: 14 },
  kpiMobile: { flexBasis: '45%', minWidth: 0, padding: 12 },
  mCard: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, padding: 12, gap: 2, backgroundColor: '#FFFFFF' },
  mGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, rowGap: 8 },
  mCell: { width: '25%', paddingRight: 6 },
  mLabel: { color: '#94A3B8', fontSize: 10.5, fontWeight: '700', fontFamily: SANS, marginBottom: 2 },
  kpiLabel: { color: '#64748B', fontSize: 11.5, fontWeight: '600', fontFamily: SANS, letterSpacing: 0.2 },
  kpiValue: { color: '#0F172A', fontSize: 22, fontWeight: '800', fontFamily: MONO },
  kpiHint: { color: '#94A3B8', fontSize: 11.5, fontFamily: SANS },
  funnelRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  funnelStep: {
    flexGrow: 1,
    flexBasis: 100,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 2,
  },
  funnelValue: { color: '#0F172A', fontSize: 20, fontWeight: '800', fontFamily: MONO },
  funnelLabel: { color: '#475569', fontSize: 12, fontWeight: '600', fontFamily: SANS },
  funnelPct: { color: '#2563EB', fontSize: 11.5, fontWeight: '700', fontFamily: SANS },
  abRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 6 },
  abCol: { flexGrow: 1, flexBasis: 260, backgroundColor: '#F8FAFC', borderRadius: 12, padding: 16, gap: 4 },
  abTitle: { color: '#0F172A', fontSize: 14, fontWeight: '700', fontFamily: SANS },
  abLine: { color: '#334155', fontSize: 12.5, fontFamily: SANS },
  abBig: { color: '#059669', fontSize: 26, fontWeight: '800', fontFamily: MONO, marginTop: 4 },
  tr: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#F1F5F9', paddingVertical: 9 },
  thRow: { borderBottomColor: '#E2E8F0' },
  th: { color: '#64748B', fontSize: 11, fontWeight: '700', fontFamily: SANS, letterSpacing: 0.3 },
  colName: { width: 220, paddingRight: 10 },
  col: { width: 96, textAlign: 'right' },
  td: { color: '#0F172A', fontSize: 12.5, fontFamily: MONO },
  tdStrong: { fontWeight: '800', color: '#059669' },
  tdName: { color: '#0F172A', fontSize: 13, fontWeight: '600', fontFamily: SANS },
  tdSub: { color: '#94A3B8', fontSize: 11, fontFamily: SANS },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  legendDot: { width: 10, height: 10, borderRadius: 3 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 140 },
  chartDay: { flex: 1, alignItems: 'center', height: '100%' },
  chartBars: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 2, width: '100%', justifyContent: 'center' },
  bar: { width: '40%', minHeight: 1, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  chartLabel: { color: '#94A3B8', fontSize: 10, fontFamily: SANS, marginTop: 4 },
});
