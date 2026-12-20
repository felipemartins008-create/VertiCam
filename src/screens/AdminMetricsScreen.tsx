import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Colors, Fonts } from '../theme/colors';
import { SubscriptionService } from '../services/supabase';
import { VslAnalyticsPanel } from '../components/VslAnalyticsPanel';

/**
 * Painel de vendas (/admin): de onde vêm visitas e vendas — orgânico x pago, por canal,
 * campanha, conjunto e anúncio. Dados do rastreio próprio (sem pixel). Só para o dono.
 */

type Range = 'today' | 'yesterday' | '7d' | '30d' | '90d' | 'all';
type Group = 'channel' | 'campaign' | 'adset' | 'ad';
type Kind = 'all' | 'organic' | 'paid';
type FunnelFilter = 'all' | 'quiz' | 'lp';

interface Row {
  channel: string;
  campaign: string;
  adset: string;
  ad: string;
  visitors: number;
  quiz_starts: number;
  offer_views: number;
  checkouts: number;
  new_sales: number;
  renewals: number;
  refunds: number;
  new_revenue_brl: number;
  revenue_brl: number;
  net_brl: number;
}

interface FunnelSummary {
  funnel: 'quiz' | 'lp';
  visitors: number;
  offer_views: number;
  checkouts: number;
  new_sales: number;
  new_revenue_brl: number;
}

interface Metrics {
  funnels?: FunnelSummary[];
  from: string;
  to: string;
  rows: Row[];
  totals: Omit<Row, 'channel' | 'campaign' | 'adset' | 'ad'>;
  daily: Array<{ day: string; visitors: number; new_sales: number; revenue_brl: number }>;
  recent: Array<{
    id: string;
    occurred_at: string;
    kind: 'new' | 'renewal' | 'other' | 'refund';
    plan: string | null;
    currency: string | null;
    amount_minor: number | null;
    gross_brl: number | null;
    channel: string;
    campaign: string | null;
    adset: string | null;
    ad: string | null;
  }>;
}

const RANGES: Array<[Range, string]> = [
  ['today', 'Hoje'],
  ['yesterday', 'Ontem'],
  ['7d', '7 dias'],
  ['30d', '30 dias'],
  ['90d', '90 dias'],
  ['all', 'Tudo'],
];
const GROUPS: Array<[Group, string]> = [
  ['channel', 'Canal'],
  ['campaign', 'Campanha'],
  ['adset', 'Conjunto'],
  ['ad', 'Anúncio'],
];
const KINDS: Array<[Kind, string]> = [
  ['all', 'Todos'],
  ['organic', 'Orgânico'],
  ['paid', 'Pago'],
];

const FUNNEL_FILTERS: Array<[FunnelFilter, string]> = [
  ['all', 'Os dois funis'],
  ['quiz', 'Quiz'],
  ['lp', 'Landing page'],
];
const FUNNEL_NAMES: Record<string, string> = { quiz: 'Quiz', lp: 'Landing page' };

const SOURCE_NAMES: Record<string, string> = {
  tiktok: 'TikTok',
  instagram: 'Instagram',
  youtube: 'YouTube',
  meta: 'Meta Ads',
  facebook: 'Facebook',
  google: 'Google',
  whatsapp: 'WhatsApp',
  kwai: 'Kwai',
  x: 'X',
};
const PLAN_NAMES: Record<string, string> = { '1_month': 'Mensal', '3_months': 'Trimestral', '6_months': 'Semestral' };
const KIND_NAMES: Record<string, string> = { new: 'Venda', renewal: 'Renovação', other: 'Cobrança', refund: 'Reembolso' };

const SITE = 'https://verticam.vercel.app';
const SHORT_LINKS: Array<[string, string]> = [
  ['Funil VSL Fechado · Brasil (PT)', `${SITE}/vsl-br`],
  ['Funil VSL Fechado · Itália (IT)', `${SITE}/vsl-it`],
  ['TikTok Brasil (LP · PT)', `${SITE}/tt-br`],
  ['TikTok Itália (LP · IT)', `${SITE}/tt-it`],
  ['TikTok Inglês (LP · EN)', `${SITE}/tt-en`],
  ['Instagram Brasil (LP · PT)', `${SITE}/ig-br`],
  ['Instagram Itália (LP · IT)', `${SITE}/ig-it`],
  ['Instagram Inglês (LP · EN)', `${SITE}/ig-en`],
  ['YouTube Brasil (LP · PT)', `${SITE}/yt-br`],
  ['YouTube Itália (LP · IT)', `${SITE}/yt-it`],
  ['YouTube Inglês (LP · EN)', `${SITE}/yt-en`],
  ['TikTok geral · divide 50/50 quiz e landing', `${SITE}/tt`],
  ['Instagram geral · divide 50/50 quiz e landing', `${SITE}/ig`],
  ['YouTube geral · divide 50/50 quiz e landing', `${SITE}/yt`],
  ['Só a landing page', `${SITE}/lp`],
  ['Só o quiz', `${SITE}/`],
];
const META_URL_PARAMS =
  'utm_source=meta&utm_medium=paid&utm_campaign={{campaign.name}}&utm_term={{adset.name}}&utm_content={{ad.name}}&utm_id={{campaign.id}}&adset_id={{adset.id}}&ad_id={{ad.id}}&placement={{site_source_name}}';
const TIKTOK_URL_PARAMS =
  'utm_source=tiktok&utm_medium=paid&utm_campaign=__CAMPAIGN_NAME__&utm_term=__AID_NAME__&utm_content=__CID_NAME__&utm_id=__CAMPAIGN_ID__&adset_id=__AID__&ad_id=__CID__';

const brl = (value: number | null | undefined) => {
  const n = typeof value === 'number' ? value : 0;
  try {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n);
  } catch {
    return `R$ ${n.toFixed(2)}`;
  }
};
const int = (n: number | null | undefined) => (typeof n === 'number' ? n.toLocaleString('pt-BR') : '0');
const pct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1).replace('.', ',')}%` : '—');

function channelLabel(channel: string): string {
  const [kind, source] = channel.split(' · ');
  if (!source) return channel;
  return `${kind} · ${SOURCE_NAMES[source] || source}`;
}

function rowTitle(row: Row, group: Group): string {
  const parts = [channelLabel(row.channel)];
  if (group !== 'channel') parts.push(row.campaign || '(sem campanha)');
  if (group === 'adset' || group === 'ad') parts.push(row.adset || '(sem conjunto)');
  if (group === 'ad') parts.push(row.ad || '(sem anúncio)');
  return parts.join('  ›  ');
}

function copy(text: string) {
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
  } catch {}
}

const Chip: React.FC<{ label: string; active: boolean; onPress: () => void }> = ({ label, active, onPress }) => (
  <TouchableOpacity onPress={onPress} activeOpacity={0.8} style={[styles.chip, active && styles.chipActive]}>
    <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
  </TouchableOpacity>
);

const Stat: React.FC<{ label: string; value: string; hint?: string; accent?: boolean }> = ({ label, value, hint, accent }) => (
  <View style={styles.stat}>
    <Text style={styles.statLabel}>{label}</Text>
    <Text style={[styles.statValue, accent && { color: Colors.accentGreen }]}>{value}</Text>
    {hint ? <Text style={styles.statHint}>{hint}</Text> : null}
  </View>
);

export const AdminMetricsScreen: React.FC = () => {
  const [mainTab, setMainTab] = useState<'sales' | 'vsl'>('sales');
  const [range, setRange] = useState<Range>('30d');
  const [group, setGroup] = useState<Group>('channel');
  const [kind, setKind] = useState<Kind>('all');
  const [funnel, setFunnel] = useState<FunnelFilter>('all');
  const [data, setData] = useState<Metrics | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'login' | 'forbidden' | 'error'>('loading');
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const token = await SubscriptionService.getAccessToken();
      if (!token) {
        setState('login');
        return;
      }
      const funnelParam = funnel === 'all' ? '' : `&funnel=${funnel}`;
      const res = await fetch(`/api/admin-metrics?range=${range}&group=${group}${funnelParam}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) return setState('login');
      if (res.status === 403) return setState('forbidden');
      if (!res.ok) return setState('error');
      setData(await res.json());
      setState('ready');
    } catch {
      setState('error');
    }
  }, [range, group, funnel]);

  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(() => {
    const all = (data && data.rows) || [];
    if (kind === 'organic') return all.filter((r) => r.channel.startsWith('Orgânico'));
    if (kind === 'paid') return all.filter((r) => r.channel.startsWith('Pago'));
    return all;
  }, [data, kind]);

  const daily = useMemo(() => ((data && data.daily) || []).slice(-60), [data]);
  const maxVisitors = Math.max(1, ...daily.map((d) => d.visitors));

  const onCopy = (id: string, text: string) => {
    copy(text);
    setCopied(id);
    setTimeout(() => setCopied((c) => (c === id ? null : c)), 1500);
  };

  if (state === 'login' || state === 'forbidden') {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Painel de vendas</Text>
        <Text style={styles.muted}>
          {state === 'login'
            ? 'Entre no app com a conta de administrador e volte para este endereço (/admin).'
            : 'Esta conta não tem acesso ao painel.'}
        </Text>
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => {
            if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.href = '/';
          }}
        >
          <Text style={styles.primaryBtnText}>Ir para o app</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const t = data && data.totals;

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Painel de métricas</Text>
          <Text style={styles.muted}>Vendas por origem · VSL Analytics (Retenção, Play Rate e Pitch)</Text>
        </View>
        {mainTab === 'sales' ? (
          <TouchableOpacity onPress={load} style={styles.refresh} activeOpacity={0.8}>
            <Text style={styles.refreshText}>Atualizar</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Abas principais: Vendas & Funil | VSL Analytics (estilo VTurb) */}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <TouchableOpacity
          onPress={() => setMainTab('sales')}
          style={[
            styles.refresh,
            mainTab === 'sales' && { backgroundColor: '#E61E2A', borderColor: '#E61E2A' },
          ]}
        >
          <Text style={[styles.refreshText, mainTab === 'sales' && { color: '#FFFFFF' }]}>
            Vendas & Funil
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setMainTab('vsl')}
          style={[
            styles.refresh,
            mainTab === 'vsl' && { backgroundColor: '#E61E2A', borderColor: '#E61E2A' },
          ]}
        >
          <Text style={[styles.refreshText, mainTab === 'vsl' && { color: '#FFFFFF' }]}>
            ▶ VSL Analytics (VTurb)
          </Text>
        </TouchableOpacity>
      </View>

      {mainTab === 'vsl' ? (
        <VslAnalyticsPanel />
      ) : (
        <>
      <View style={styles.chipRow}>
        {RANGES.map(([id, label]) => (
          <Chip key={id} label={label} active={range === id} onPress={() => setRange(id)} />
        ))}
      </View>
      <View style={styles.chipRow}>
        {FUNNEL_FILTERS.map(([id, label]) => (
          <Chip key={id} label={label} active={funnel === id} onPress={() => setFunnel(id)} />
        ))}
      </View>

      {state === 'loading' && !data ? (
        <View style={styles.loading}>
          <ActivityIndicator color={Colors.primary} />
        </View>
      ) : state === 'error' && !data ? (
        <Text style={styles.muted}>Não foi possível carregar os números. Toque em Atualizar.</Text>
      ) : t ? (
        <>
          <View style={styles.statsGrid}>
            <Stat label="Visitantes" value={int(t.visitors)} />
            <Stat label="Iniciaram o quiz" value={int(t.quiz_starts)} hint={pct(t.quiz_starts, t.visitors)} />
            <Stat label="Viram a oferta" value={int(t.offer_views)} hint={pct(t.offer_views, t.visitors)} />
            <Stat label="Abriram o checkout" value={int(t.checkouts)} hint={pct(t.checkouts, t.visitors)} />
            <Stat label="Vendas novas" value={int(t.new_sales)} hint={`${pct(t.new_sales, t.visitors)} das visitas`} accent />
            <Stat label="Receita das vendas novas" value={brl(t.new_revenue_brl)} accent />
            <Stat
              label="Receita total"
              value={brl(t.revenue_brl)}
              hint={`${int(t.renewals)} renovações · ${int(t.refunds)} reembolsos`}
            />
            <Stat label="Líquido (após taxas Stripe)" value={brl(t.net_brl)} />
          </View>

          {data!.funnels && data!.funnels.length ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Teste A/B · Quiz x Landing page</Text>
              <View style={styles.abRow}>
                {data!.funnels.map((f) => (
                  <View key={f.funnel} style={styles.abCol}>
                    <Text style={styles.abTitle}>{FUNNEL_NAMES[f.funnel] || f.funnel}</Text>
                    <Text style={styles.abLine}>
                      <Text style={styles.rowStatValue}>{int(f.visitors)}</Text> visitantes
                    </Text>
                    <Text style={styles.abLine}>
                      <Text style={styles.rowStatValue}>{int(f.offer_views)}</Text> viram os preços ({pct(f.offer_views, f.visitors)})
                    </Text>
                    <Text style={styles.abLine}>
                      <Text style={styles.rowStatValue}>{int(f.checkouts)}</Text> abriram o checkout ({pct(f.checkouts, f.visitors)})
                    </Text>
                    <Text style={styles.abLine}>
                      <Text style={[styles.rowStatValue, { color: Colors.accentGreen }]}>{int(f.new_sales)}</Text> vendas
                    </Text>
                    <Text style={styles.abConv}>{pct(f.new_sales, f.visitors)}</Text>
                    <Text style={styles.statHint}>conversão visita → venda</Text>
                    <Text style={styles.rowRevenue}>{brl(f.new_revenue_brl)}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.statHint}>
                Compare só depois de algumas centenas de visitas em cada funil: com poucos números a diferença pode ser sorte.
              </Text>
            </View>
          ) : null}

          {daily.length > 1 ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Visitantes por dia · vendas novas em verde</Text>
              <View style={styles.chart}>
                {daily.map((d) => (
                  <View key={d.day} style={styles.barCol}>
                    {d.new_sales > 0 ? <Text style={styles.barSales}>{d.new_sales}</Text> : null}
                    <View style={[styles.bar, { height: Math.max(2, (d.visitors / maxVisitors) * 110) }, d.new_sales > 0 && styles.barWithSale]} />
                  </View>
                ))}
              </View>
              <View style={styles.chartAxis}>
                <Text style={styles.axisText}>{daily[0].day.split('-').reverse().slice(0, 2).join('/')}</Text>
                <Text style={styles.axisText}>{daily[daily.length - 1].day.split('-').reverse().slice(0, 2).join('/')}</Text>
              </View>
            </View>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.cardTitle}>De onde vêm as vendas</Text>
            <View style={styles.chipRow}>
              {GROUPS.map(([id, label]) => (
                <Chip key={id} label={label} active={group === id} onPress={() => setGroup(id)} />
              ))}
            </View>
            <View style={styles.chipRow}>
              {KINDS.map(([id, label]) => (
                <Chip key={id} label={label} active={kind === id} onPress={() => setKind(id)} />
              ))}
            </View>
            {state === 'loading' ? <ActivityIndicator color={Colors.primary} style={{ marginVertical: 12 }} /> : null}
            {rows.length === 0 ? (
              <Text style={styles.muted}>Nenhum dado neste período.</Text>
            ) : (
              rows.map((row, i) => (
                <View key={`${row.channel}|${row.campaign}|${row.adset}|${row.ad}|${i}`} style={styles.row}>
                  <Text style={styles.rowTitle}>{rowTitle(row, group)}</Text>
                  <View style={styles.rowStats}>
                    <Text style={styles.rowStat}>
                      <Text style={styles.rowStatValue}>{int(row.visitors)}</Text> visitas
                    </Text>
                    <Text style={styles.rowStat}>
                      <Text style={styles.rowStatValue}>{int(row.quiz_starts)}</Text> quiz
                    </Text>
                    <Text style={styles.rowStat}>
                      <Text style={styles.rowStatValue}>{int(row.checkouts)}</Text> checkout
                    </Text>
                    <Text style={styles.rowStat}>
                      <Text style={[styles.rowStatValue, { color: Colors.accentGreen }]}>{int(row.new_sales)}</Text> vendas
                    </Text>
                    <Text style={styles.rowStat}>
                      conv. <Text style={styles.rowStatValue}>{pct(row.new_sales, row.visitors)}</Text>
                    </Text>
                  </View>
                  <Text style={styles.rowRevenue}>
                    {brl(row.revenue_brl)}
                    {row.renewals || row.refunds ? (
                      <Text style={styles.rowRevenueHint}>
                        {'  '}({int(row.renewals)} renov. · {int(row.refunds)} reemb.)
                      </Text>
                    ) : null}
                  </Text>
                </View>
              ))
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Últimas cobranças</Text>
            {(data!.recent || []).length === 0 ? (
              <Text style={styles.muted}>Nenhuma cobrança neste período.</Text>
            ) : (
              data!.recent.map((s) => (
                <View key={s.id} style={styles.saleRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.saleTitle}>
                      {KIND_NAMES[s.kind] || s.kind}
                      {s.plan ? ` · ${PLAN_NAMES[s.plan] || s.plan}` : ''}
                    </Text>
                    <Text style={styles.saleMeta}>
                      {new Date(s.occurred_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} ·{' '}
                      {channelLabel(s.channel)}
                      {s.campaign ? ` › ${s.campaign}` : ''}
                      {s.ad ? ` › ${s.ad}` : ''}
                    </Text>
                  </View>
                  <Text style={[styles.saleValue, s.kind === 'refund' && { color: Colors.primary }]}>
                    {s.gross_brl != null ? brl(s.gross_brl) : '—'}
                  </Text>
                </View>
              ))
            )}
          </View>
        </>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Seus links rastreados</Text>
        <Text style={styles.muted}>Use estes links na bio de cada rede. Cada um marca a origem da visita.</Text>
        {SHORT_LINKS.map(([label, url]) => (
          <View key={url} style={styles.linkRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.linkLabel}>{label}</Text>
              <Text style={styles.linkUrl}>{url}</Text>
            </View>
            <TouchableOpacity style={styles.copyBtn} onPress={() => onCopy(url, url)}>
              <Text style={styles.copyText}>{copied === url ? 'Copiado' : 'Copiar'}</Text>
            </TouchableOpacity>
          </View>
        ))}
        <Text style={[styles.cardTitle, { marginTop: 16 }]}>Anúncios: “Parâmetros de URL”</Text>
        <Text style={styles.muted}>
          Cole no campo “Parâmetros de URL” de cada anúncio. O Meta/TikTok preenche campanha, conjunto e anúncio sozinho.
        </Text>
        {[
          ['Meta Ads (Facebook e Instagram)', META_URL_PARAMS],
          ['TikTok Ads', TIKTOK_URL_PARAMS],
        ].map(([label, params]) => (
          <View key={label} style={styles.linkRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.linkLabel}>{label}</Text>
              <Text style={styles.linkUrl} numberOfLines={2}>
                {params}
              </Text>
            </View>
            <TouchableOpacity style={styles.copyBtn} onPress={() => onCopy(label, params)}>
              <Text style={styles.copyText}>{copied === label ? 'Copiado' : 'Copiar'}</Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 48, maxWidth: 980, width: '100%', alignSelf: 'center', gap: 14 },
  center: { flex: 1, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 8 },
  title: { color: Colors.textPrimary, fontSize: 24, fontWeight: '800', fontFamily: Fonts.display },
  muted: { color: Colors.textSecondary, fontSize: 13, lineHeight: 18, fontFamily: Fonts.body },
  refresh: { borderWidth: 1, borderColor: Colors.cardBorder, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  refreshText: { color: Colors.textPrimary, fontWeight: '700', fontSize: 13 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: Colors.cardBackground,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { color: Colors.textSecondary, fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: '#FFFFFF' },
  loading: { paddingVertical: 40, alignItems: 'center' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: {
    flexGrow: 1,
    flexBasis: 150,
    backgroundColor: Colors.cardBackground,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    padding: 14,
    gap: 4,
  },
  statLabel: { color: Colors.textSecondary, fontSize: 12, fontWeight: '600' },
  statValue: { color: Colors.textPrimary, fontSize: 22, fontWeight: '800', fontFamily: Fonts.mono },
  statHint: { color: Colors.textMuted, fontSize: 12 },
  abRow: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  abCol: {
    flex: 1,
    minWidth: 150,
    gap: 4,
    backgroundColor: Colors.surfaceDark,
    borderRadius: 12,
    padding: 12,
  },
  abTitle: { color: Colors.textPrimary, fontSize: 15, fontWeight: '800', marginBottom: 4 },
  abLine: { color: Colors.textSecondary, fontSize: 12.5 },
  abConv: { color: Colors.accentGreen, fontSize: 24, fontWeight: '800', fontFamily: Fonts.mono, marginTop: 6 },
  card: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    padding: 16,
    gap: 10,
  },
  cardTitle: { color: Colors.textPrimary, fontSize: 15, fontWeight: '800' },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 130, gap: 2 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '100%', maxWidth: 18, backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 3 },
  barWithSale: { backgroundColor: Colors.accentGreen },
  barSales: { color: Colors.accentGreen, fontSize: 10, fontWeight: '800', marginBottom: 2 },
  chartAxis: { flexDirection: 'row', justifyContent: 'space-between' },
  axisText: { color: Colors.textMuted, fontSize: 11, fontFamily: Fonts.mono },
  row: { borderTopWidth: 1, borderTopColor: Colors.cardBorder, paddingTop: 10, gap: 6 },
  rowTitle: { color: Colors.textPrimary, fontSize: 14, fontWeight: '700' },
  rowStats: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4 },
  rowStat: { color: Colors.textSecondary, fontSize: 12 },
  rowStatValue: { color: Colors.textPrimary, fontWeight: '800', fontFamily: Fonts.mono },
  rowRevenue: { color: Colors.textPrimary, fontSize: 15, fontWeight: '800', fontFamily: Fonts.mono },
  rowRevenueHint: { color: Colors.textMuted, fontSize: 12, fontWeight: '500' },
  saleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: Colors.cardBorder, paddingTop: 10 },
  saleTitle: { color: Colors.textPrimary, fontSize: 14, fontWeight: '700' },
  saleMeta: { color: Colors.textMuted, fontSize: 12, marginTop: 2 },
  saleValue: { color: Colors.accentGreen, fontSize: 15, fontWeight: '800', fontFamily: Fonts.mono },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: Colors.cardBorder, paddingTop: 10 },
  linkLabel: { color: Colors.textPrimary, fontSize: 13, fontWeight: '700' },
  linkUrl: { color: Colors.textSecondary, fontSize: 12, fontFamily: Fonts.mono, marginTop: 2 },
  copyBtn: { backgroundColor: Colors.surfaceHighlight, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  copyText: { color: Colors.textPrimary, fontSize: 12, fontWeight: '700' },
  primaryBtn: { backgroundColor: Colors.primary, borderRadius: 14, paddingHorizontal: 22, paddingVertical: 14, marginTop: 8 },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
});
