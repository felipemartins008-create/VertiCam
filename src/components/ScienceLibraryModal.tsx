import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { BookOpen, CheckCircle2, ExternalLink, Search, Sparkles, X } from 'lucide-react-native';
import { Colors, Fonts } from '../theme/colors';
import { LandingLanguage } from '../locales/landingTranslations';

interface StudyItem {
  pmid: string;
  doi: string;
  title: string;
  journal: string;
  year: number;
  firstAuthor: string;
  url: string;
}

interface StudyModule {
  id: string;
  name: string;
  rule: string;
  count: number;
  studies: StudyItem[];
}

interface ScienceDataset {
  totalStudies: number;
  source: string;
  modules: StudyModule[];
}

let cachedDataset: ScienceDataset | null = null;

const UI_COPY: Record<
  LandingLanguage,
  {
    badge: string;
    title: string;
    subtitle: string;
    all: string;
    searchPlaceholder: string;
    loading: string;
    error: string;
    showing: string;
    openPubMed: string;
    algorithmLabel: string;
    disclaimer: string;
    moduleNames: Record<string, string>;
    moduleRules: Record<string, string>;
  }
> = {
  pt: {
    badge: 'BASE CIENTÍFICA AUDITÁVEL · PUBMED',
    title: '380 Estudos Revisados por Pares',
    subtitle:
      'Cada decisão do algoritmo do VertiCam é fundamentada em literatura científica real. Clique em qualquer artigo para abrir no PubMed.',
    all: 'Todos',
    searchPlaceholder: 'Buscar por tema, revista, ano ou PMID…',
    loading: 'Carregando base científica…',
    error: 'Não foi possível carregar os estudos agora. Tente novamente.',
    showing: '{{n}} estudos encontrados',
    openPubMed: 'PubMed',
    algorithmLabel: 'APLICAÇÃO NO ALGORITMO',
    disclaimer:
      'Referências públicas da literatura científica que fundamentam os métodos do algoritmo. A listagem não implica afiliação ou endosso dos autores, instituições ou periódicos ao VertiCam.',
    moduleNames: {
      opl_power_load: 'Carga Ótima OPL',
      vbt_velocity_loss: 'VBT & Corte 10%',
      cmj_cns_readiness: 'SNC & CMJ',
      fv_profile_eur: 'Força-Velocidade & EUR',
      camera_flight_time: 'Câmera & Voo',
      patellar_tendon_isometrics: 'Tendão Patelar',
      volleyball_plyometrics: 'Vôlei & Pliometria',
    },
    moduleRules: {
      opl_power_load: 'Alvo de potência máxima (~20 cm / ~1 m/s no jump squat) com ajuste automático de carga sem 1RM.',
      vbt_velocity_loss: 'Interrupção automática da série ao atingir ~10% de queda de altura para maximizar potência sem fadiga excessiva.',
      cmj_cns_readiness: 'Check-in diário de prontidão do SNC (Verde ≥95%, Amarela 85–94%, Vermelha <85%) pela variação do CMJ.',
      fv_profile_eur: 'Diagnóstico entre déficit de força (Squat Jump com pausa) e déficit elástico (CMJ dinâmico) via razão CMJ/SJ.',
      camera_flight_time: 'Cálculo da altura do salto pelo tempo de voo (h = g·t²/8) usando a câmera do celular em alta taxa de quadros.',
      patellar_tendon_isometrics: 'Protocolos isométricos e trava de proteção para dor no joelho e sobrecarga tendínea em atletas de salto.',
      volleyball_plyometrics: 'Transferência de potência de membros inferiores, pliometria e ciclo alongamento-encurtamento para o vôlei.',
    },
  },
  it: {
    badge: 'BASE SCIENTIFICA VERIFICABILE · PUBMED',
    title: '380 Studi Peer-Reviewed',
    subtitle:
      'Ogni decisione dell’algoritmo VertiCam nasce dalla letteratura scientifica reale. Tocca qualsiasi studio per aprirlo su PubMed.',
    all: 'Tutti',
    searchPlaceholder: 'Cerca per tema, rivista, anno o PMID…',
    loading: 'Caricamento studi scientifici…',
    error: 'Impossibile caricare gli studi ora. Riprova.',
    showing: '{{n}} studi trovati',
    openPubMed: 'PubMed',
    algorithmLabel: 'APPLICAZIONE NELL’ALGORITMO',
    disclaimer:
      'Riferimenti pubblici della letteratura scientifica alla base dei metodi dell’algoritmo. L’elenco non implica affiliazione o approvazione da parte degli autori, degli istituti o delle riviste verso VertiCam.',
    moduleNames: {
      opl_power_load: 'Carico Ottimale OPL',
      vbt_velocity_loss: 'VBT & Soglia 10%',
      cmj_cns_readiness: 'SNC & CMJ',
      fv_profile_eur: 'Profilo F-V & EUR',
      camera_flight_time: 'Fotocamera & Volo',
      patellar_tendon_isometrics: 'Tendine Rotuleo',
      volleyball_plyometrics: 'Pallavolo & Pliometria',
    },
    moduleRules: {
      opl_power_load: 'Zona di massima potenza (~20 cm / ~1 m/s nello squat jump) con regolazione automatica del carico senza 1RM.',
      vbt_velocity_loss: 'Interruzione automatica della serie al ~10% di calo di altezza per massimizzare la potenza con bassa fatica.',
      cmj_cns_readiness: 'Check-in giornaliero del SNC (Verde ≥95%, Gialla 85–94%, Rossa <85%) tramite variazione del CMJ.',
      fv_profile_eur: 'Diagnosi tra deficit di forza (Squat Jump con pausa) e deficit elastico (CMJ dinamico) tramite rapporto CMJ/SJ.',
      camera_flight_time: 'Calcolo dell’altezza del salto dal tempo di volo (h = g·t²/8) con la fotocamera dello smartphone in slow-motion.',
      patellar_tendon_isometrics: 'Protocolli isometrici e controllo del dolore al ginocchio per proteggere il tendine rotuleo.',
      volleyball_plyometrics: 'Trasferimento della potenza degli arti inferiori e della pliometria al salto nella pallavolo.',
    },
  },
  en: {
    badge: 'VERIFIABLE SCIENCE LIBRARY · PUBMED',
    title: '380 Peer-Reviewed Studies',
    subtitle:
      'Every decision inside VertiCam’s algorithm is grounded in real sports science literature. Click any paper to verify it directly on PubMed.',
    all: 'All',
    searchPlaceholder: 'Search by topic, journal, year, or PMID…',
    loading: 'Loading scientific library…',
    error: 'Could not load studies right now. Please try again.',
    showing: '{{n}} studies found',
    openPubMed: 'PubMed',
    algorithmLabel: 'HOW VERTICAM APPLIES THIS',
    disclaimer:
      'Public peer-reviewed references underlying the algorithm’s methods. Listing these studies does not imply affiliation with or endorsement by the authors, institutions, or journals.',
    moduleNames: {
      opl_power_load: 'Optimum Power Load',
      vbt_velocity_loss: 'VBT & 10% Cutoff',
      cmj_cns_readiness: 'CNS & CMJ',
      fv_profile_eur: 'Force-Velocity & EUR',
      camera_flight_time: 'Camera & Flight',
      patellar_tendon_isometrics: 'Patellar Tendon',
      volleyball_plyometrics: 'Volleyball & Plyo',
    },
    moduleRules: {
      opl_power_load: 'Targets the ~20 cm / ~1 m/s peak power zone in jump squats with automatic set-by-set load adjustments.',
      vbt_velocity_loss: 'Automatically caps sets at ~10% jump height loss to maximize power adaptations with minimal fatigue.',
      cmj_cns_readiness: 'Daily CNS readiness check-in (Green ≥95%, Yellow 85–94%, Red <85%) based on CMJ performance.',
      fv_profile_eur: 'Distinguishes strength deficit (paused Squat Jump) vs. elastic deficit (dynamic CMJ) via CMJ/SJ ratio.',
      camera_flight_time: 'Calculates jump height from flight time (h = g·t²/8) using high-frame-rate smartphone video.',
      patellar_tendon_isometrics: 'Isometric tendon protocols and knee-pain safeguards tailored for jumping athletes.',
      volleyball_plyometrics: 'Lower-body ballistic power, plyometrics, and stretch-shortening cycle transfer for volleyball.',
    },
  },
};

interface Props {
  visible: boolean;
  onClose: () => void;
  lang: LandingLanguage;
  initialModuleId?: string | null;
}

export const ScienceLibraryModal: React.FC<Props> = ({
  visible,
  onClose,
  lang,
  initialModuleId = null,
}) => {
  const copy = UI_COPY[lang] || UI_COPY.en;
  const [data, setData] = useState<ScienceDataset | null>(cachedDataset);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [activeModule, setActiveModule] = useState<string>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!visible) return;
    setActiveModule(initialModuleId || 'all');
    if (cachedDataset) {
      setData(cachedDataset);
      return;
    }
    let alive = true;
    setLoading(true);
    setError(false);
    fetch('/science-380.json')
      .then((res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then((json: ScienceDataset) => {
        cachedDataset = json;
        if (alive) {
          setData(json);
          setLoading(false);
        }
      })
      .catch(() => {
        if (alive) {
          setError(true);
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [visible, initialModuleId]);

  // Injeta scrollbar escura fina na web para eliminar a barra cinza padrão do Windows
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (document.getElementById('vc-science-modal-css')) return;
    const style = document.createElement('style');
    style.id = 'vc-science-modal-css';
    style.textContent = `
      .vc-science-scroll::-webkit-scrollbar { width: 6px; }
      .vc-science-scroll::-webkit-scrollbar-track { background: transparent; }
      .vc-science-scroll::-webkit-scrollbar-thumb { background: #2E2E36; border-radius: 999px; }
      .vc-science-scroll::-webkit-scrollbar-thumb:hover { background: #E61E2A; }
    `;
    document.head.appendChild(style);
  }, [visible]);

  const filteredStudies = useMemo(() => {
    if (!data) return [];
    const mods =
      activeModule === 'all'
        ? data.modules
        : data.modules.filter((m) => m.id === activeModule);
    const q = query.trim().toLowerCase();
    const list: Array<StudyItem & { moduleId: string }> = [];
    for (const m of mods) {
      for (const s of m.studies) {
        if (
          !q ||
          s.title.toLowerCase().includes(q) ||
          s.journal.toLowerCase().includes(q) ||
          String(s.year).includes(q) ||
          s.pmid.includes(q) ||
          (s.doi && s.doi.toLowerCase().includes(q))
        ) {
          list.push({ ...s, moduleId: m.id });
        }
      }
    }
    return list;
  }, [data, activeModule, query]);

  const activeRuleText =
    activeModule !== 'all' ? copy.moduleRules[activeModule] || null : null;

  const openUrl = (url: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {/* Linha de destaque carmesim no topo */}
          <View style={styles.topAccentBar} />

          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, gap: 5 }}>
              <View style={styles.badgePill}>
                <BookOpen size={12} color={Colors.primary} strokeWidth={2.5} />
                <Text style={styles.badgeText}>{copy.badge}</Text>
              </View>
              <Text style={styles.title}>{copy.title}</Text>
              <Text style={styles.subtitle}>{copy.subtitle}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.8}>
              <X size={19} color={Colors.textPrimary} strokeWidth={2.4} />
            </TouchableOpacity>
          </View>

          {/* Barra de controles: Busca + Filtros visíveis em grade limpa */}
          <View style={styles.controlsArea}>
            <View style={styles.searchRow}>
              <View style={styles.searchWrap}>
                <Search size={15} color={Colors.textMuted} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder={copy.searchPlaceholder}
                  placeholderTextColor={Colors.textMuted}
                  style={styles.searchInput}
                />
                {query ? (
                  <TouchableOpacity onPress={() => setQuery('')} hitSlop={8}>
                    <X size={15} color={Colors.textMuted} />
                  </TouchableOpacity>
                ) : null}
              </View>
              {data && !loading ? (
                <View style={styles.countPill}>
                  <CheckCircle2 size={13} color="#10B981" strokeWidth={2.4} />
                  <Text style={styles.countPillText}>
                    {copy.showing.replace('{{n}}', String(filteredStudies.length))}
                  </Text>
                </View>
              ) : null}
            </View>

            {data ? (
              <View style={styles.chipsWrap}>
                <TouchableOpacity
                  onPress={() => setActiveModule('all')}
                  activeOpacity={0.85}
                  style={[styles.chip, activeModule === 'all' && styles.chipActive]}
                >
                  <Text style={[styles.chipText, activeModule === 'all' && styles.chipTextActive]}>
                    {copy.all}
                  </Text>
                  <Text style={[styles.chipCount, activeModule === 'all' && styles.chipCountActive]}>
                    {data.totalStudies}
                  </Text>
                </TouchableOpacity>
                {data.modules.map((m) => {
                  const isOn = activeModule === m.id;
                  return (
                    <TouchableOpacity
                      key={m.id}
                      onPress={() => setActiveModule(m.id)}
                      activeOpacity={0.85}
                      style={[styles.chip, isOn && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, isOn && styles.chipTextActive]}>
                        {copy.moduleNames[m.id] || m.name}
                      </Text>
                      <Text style={[styles.chipCount, isOn && styles.chipCountActive]}>
                        {m.count}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}

            {activeRuleText ? (
              <View style={styles.ruleBanner}>
                <Sparkles size={14} color={Colors.primary} strokeWidth={2.3} style={{ marginTop: 2 }} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.ruleLabel}>{copy.algorithmLabel}</Text>
                  <Text style={styles.ruleText}>{activeRuleText}</Text>
                </View>
              </View>
            ) : null}
          </View>

          {/* Lista de Estudos */}
          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            {...(Platform.OS === 'web' ? ({ className: 'vc-science-scroll' } as any) : {})}
          >
            {loading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator size="large" color={Colors.primary} />
                <Text style={styles.centerText}>{copy.loading}</Text>
              </View>
            ) : error ? (
              <View style={styles.centerBox}>
                <Text style={styles.centerText}>{copy.error}</Text>
              </View>
            ) : (
              filteredStudies.map((s, idx) => (
                <TouchableOpacity
                  key={`${s.pmid}-${idx}`}
                  onPress={() => openUrl(s.url)}
                  activeOpacity={0.86}
                  style={styles.studyCard}
                >
                  <View style={styles.studyTop}>
                    <View style={styles.studyIndexPill}>
                      <Text style={styles.studyIndex}>#{String(idx + 1).padStart(3, '0')}</Text>
                    </View>
                    <View style={styles.studyYearPill}>
                      <Text style={styles.studyYear}>{s.year}</Text>
                    </View>
                    <Text style={styles.studyPmid}>PMID {s.pmid}</Text>
                    <View style={{ flex: 1 }} />
                    <View style={styles.pubmedBtn}>
                      <Text style={styles.pubmedBtnText}>{copy.openPubMed}</Text>
                      <ExternalLink size={12} color="#E4E4E7" strokeWidth={2.3} />
                    </View>
                  </View>
                  <Text style={styles.studyTitle}>{s.title}</Text>
                  <Text style={styles.studyMeta} numberOfLines={1}>
                    {s.journal}
                    {s.doi ? `  ·  DOI: ${s.doi}` : ''}
                  </Text>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>

          {/* Disclaimer de independência bibliográfica */}
          <View style={styles.disclaimerBar}>
            <Text style={styles.disclaimerText}>{copy.disclaimer}</Text>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 4, 7, 0.86)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(8px)' } as any) : {}),
  },
  sheet: {
    width: '100%',
    maxWidth: 840,
    maxHeight: '90%',
    backgroundColor: '#0E0E12',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#26262E',
    overflow: 'hidden',
    ...(Platform.OS === 'web'
      ? ({ boxShadow: '0 28px 80px rgba(0, 0, 0, 0.72)' } as any)
      : {}),
  },
  topAccentBar: {
    height: 3,
    width: '100%',
    backgroundColor: Colors.primary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderColor: '#1B1B21',
  },
  badgePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(230, 30, 42, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.28)',
  },
  badgeText: {
    color: Colors.primary,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 23,
    fontFamily: Fonts.display,
    fontWeight: '900',
    marginTop: 2,
  },
  subtitle: {
    color: '#A1A1AA',
    fontSize: 13.5,
    lineHeight: 20,
    maxWidth: 640,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#1A1A21',
    borderWidth: 1,
    borderColor: '#2A2A33',
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlsArea: {
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 12,
    gap: 12,
    borderBottomWidth: 1,
    borderColor: '#1B1B21',
    backgroundColor: '#111116',
  },
  searchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  searchWrap: {
    flex: 1,
    minWidth: 220,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#17171D',
    borderWidth: 1,
    borderColor: '#2A2A34',
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13.5,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
  },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 42,
    paddingHorizontal: 13,
    borderRadius: 12,
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
  },
  countPillText: {
    color: '#D4D4D8',
    fontSize: 12.5,
    fontWeight: '700',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#17171D',
    borderWidth: 1,
    borderColor: '#272730',
  },
  chipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    color: '#D4D4D8',
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  chipCount: {
    color: '#38BDF8',
    fontSize: 11,
    fontFamily: Fonts.mono,
    fontWeight: '800',
  },
  chipCountActive: {
    color: 'rgba(255, 255, 255, 0.92)',
  },
  ruleBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(230, 30, 42, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.24)',
  },
  ruleLabel: {
    color: Colors.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  ruleText: {
    color: '#E4E4E7',
    fontSize: 12.5,
    lineHeight: 18,
  },
  list: {
    flex: 1,
    ...(Platform.OS === 'web'
      ? ({ scrollbarWidth: 'thin', scrollbarColor: '#2E2E36 transparent' } as any)
      : {}),
  },
  listContent: {
    paddingHorizontal: 24,
    paddingVertical: 16,
    gap: 10,
  },
  centerBox: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 12,
  },
  centerText: {
    color: Colors.textSecondary,
    fontSize: 14,
  },
  studyCard: {
    backgroundColor: '#14141A',
    borderRadius: 14,
    padding: 15,
    borderWidth: 1,
    borderColor: '#23232C',
    gap: 8,
  },
  studyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  studyIndexPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
  },
  studyIndex: {
    color: '#F43F4A',
    fontSize: 11,
    fontFamily: Fonts.mono,
    fontWeight: '800',
  },
  studyYearPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
  },
  studyYear: {
    color: '#38BDF8',
    fontSize: 11,
    fontFamily: Fonts.mono,
    fontWeight: '800',
  },
  studyPmid: {
    color: '#8B8B98',
    fontSize: 11,
    fontFamily: Fonts.mono,
    fontWeight: '500',
  },
  pubmedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#1E1E26',
    borderWidth: 1,
    borderColor: '#2E2E38',
  },
  pubmedBtnText: {
    color: '#E4E4E7',
    fontSize: 11,
    fontWeight: '700',
  },
  studyTitle: {
    color: '#FAFAFA',
    fontSize: 14.5,
    fontWeight: '700',
    lineHeight: 21,
  },
  studyMeta: {
    color: '#8E8E9B',
    fontSize: 12,
  },
  disclaimerBar: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderColor: '#1B1B21',
    backgroundColor: '#0A0A0D',
  },
  disclaimerText: {
    color: '#71717A',
    fontSize: 11,
    lineHeight: 16,
  },
});
