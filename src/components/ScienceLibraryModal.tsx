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
  useWindowDimensions,
  View,
} from 'react-native';
import { BookOpen, CheckCircle2, ChevronDown, ExternalLink, Search, X } from 'lucide-react-native';
import { Fonts } from '../theme/colors';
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

const ACADEMIC_NAVY = '#1B365D';
const PUBMED_BLUE = '#205493';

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
    sidebarTitle: string;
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
    sidebarTitle: 'ÁREAS DE PESQUISA',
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
    sidebarTitle: 'AREE DI RICERCA',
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
    sidebarTitle: 'RESEARCH AREAS',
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
  const { width } = useWindowDimensions();
  const isWide = width >= 720;
  const [data, setData] = useState<ScienceDataset | null>(cachedDataset);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [activeModule, setActiveModule] = useState<string>('all');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!visible) return;
    setActiveModule(initialModuleId || 'all');
    setDropdownOpen(false);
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

  // Injeta scrollbar fina clara na web para combinar com o tema editorial científico
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof document === 'undefined') return;
    let style = document.getElementById('vc-science-modal-css') as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement('style');
      style.id = 'vc-science-modal-css';
      document.head.appendChild(style);
    }
    style.textContent = `
      .vc-science-scroll::-webkit-scrollbar { width: 6px; }
      .vc-science-scroll::-webkit-scrollbar-track { background: #F8FAFC; }
      .vc-science-scroll::-webkit-scrollbar-thumb { background: #CBD5E1; border-radius: 999px; }
      .vc-science-scroll::-webkit-scrollbar-thumb:hover { background: #94A3B8; }
    `;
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

  const activeModuleLabel =
    activeModule === 'all'
      ? `${copy.all} (${data?.totalStudies ?? 380})`
      : `${copy.moduleNames[activeModule] || activeModule} (${
          data?.modules.find((m) => m.id === activeModule)?.count ?? ''
        })`;

  const selectModule = (id: string) => {
    setActiveModule(id);
    setDropdownOpen(false);
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.backdrop, !isWide && styles.backdropMobile]}>
        <View style={[styles.sheet, !isWide && styles.sheetMobile]}>
          {/* Barra institucional azul-marinho (estilo PubMed / NIH) */}
          <View style={styles.topAccentBar} />

          {/* Header */}
          <View style={[styles.header, !isWide && styles.headerMobile]}>
            <View style={{ flex: 1, gap: isWide ? 4 : 2 }}>
              <View style={styles.badgePill}>
                <BookOpen size={12} color={PUBMED_BLUE} strokeWidth={2.2} />
                <Text style={styles.badgeText}>{copy.badge}</Text>
              </View>
              <Text style={[styles.title, !isWide && styles.titleMobile]}>{copy.title}</Text>
              {isWide ? <Text style={styles.subtitle}>{copy.subtitle}</Text> : null}
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.8}>
              <X size={18} color="#374151" strokeWidth={2.2} />
            </TouchableOpacity>
          </View>

          {/* Corpo principal: Barra lateral acadêmica (desktop) + Lista bibliográfica */}
          <View style={[styles.bodySplit, !isWide && { flexDirection: 'column' }]}>
            {/* Sidebar esquerda no desktop (estilo PubMed / ScienceDirect) */}
            {isWide && data ? (
              <View style={styles.sidebar}>
                <Text style={styles.sidebarHeading}>{copy.sidebarTitle}</Text>
                <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 2 }}>
                  <TouchableOpacity
                    onPress={() => selectModule('all')}
                    activeOpacity={0.8}
                    style={[styles.sideItem, activeModule === 'all' && styles.sideItemActive]}
                  >
                    <Text
                      style={[
                        styles.sideItemText,
                        activeModule === 'all' && styles.sideItemTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {copy.all}
                    </Text>
                    <Text
                      style={[
                        styles.sideItemCount,
                        activeModule === 'all' && styles.sideItemCountActive,
                      ]}
                    >
                      {data.totalStudies}
                    </Text>
                  </TouchableOpacity>
                  {data.modules.map((m) => {
                    const isOn = activeModule === m.id;
                    return (
                      <TouchableOpacity
                        key={m.id}
                        onPress={() => selectModule(m.id)}
                        activeOpacity={0.8}
                        style={[styles.sideItem, isOn && styles.sideItemActive]}
                      >
                        <Text
                          style={[styles.sideItemText, isOn && styles.sideItemTextActive]}
                          numberOfLines={1}
                        >
                          {copy.moduleNames[m.id] || m.name}
                        </Text>
                        <Text
                          style={[styles.sideItemCount, isOn && styles.sideItemCountActive]}
                        >
                          {m.count}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            {/* Coluna direita: Busca + Dropdown (mobile) + Nota + Lista */}
            <View style={styles.mainCol}>
              <View style={[styles.controlsArea, !isWide && styles.controlsAreaMobile]}>
                <View style={styles.searchRow}>
                  <View style={styles.searchWrap}>
                    <Search size={15} color="#6B7280" />
                    <TextInput
                      value={query}
                      onChangeText={setQuery}
                      placeholder={copy.searchPlaceholder}
                      placeholderTextColor="#9CA3AF"
                      style={styles.searchInput}
                    />
                    {query ? (
                      <TouchableOpacity onPress={() => setQuery('')} hitSlop={8}>
                        <X size={15} color="#6B7280" />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  {isWide && data && !loading ? (
                    <View style={styles.countPill}>
                      <CheckCircle2 size={13} color={ACADEMIC_NAVY} strokeWidth={2.2} />
                      <Text style={styles.countPillText}>
                        {copy.showing.replace('{{n}}', String(filteredStudies.length))}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {/* Seletor compacto em dropdown no celular */}
                {!isWide && data ? (
                  <View style={{ gap: 6 }}>
                    <TouchableOpacity
                      onPress={() => setDropdownOpen((o) => !o)}
                      activeOpacity={0.85}
                      style={styles.mobileSelectBtn}
                    >
                      <Text style={styles.mobileSelectLabel}>{copy.sidebarTitle}:</Text>
                      <Text style={styles.mobileSelectValue} numberOfLines={1}>
                        {activeModuleLabel}
                      </Text>
                      <ChevronDown
                        size={16}
                        color={ACADEMIC_NAVY}
                        style={{ transform: [{ rotate: dropdownOpen ? '180deg' : '0deg' }] }}
                      />
                    </TouchableOpacity>
                    {dropdownOpen ? (
                      <View style={styles.mobileDropdownMenu}>
                        <TouchableOpacity
                          onPress={() => selectModule('all')}
                          style={[styles.sideItem, activeModule === 'all' && styles.sideItemActive]}
                        >
                          <Text
                            style={[
                              styles.sideItemText,
                              activeModule === 'all' && styles.sideItemTextActive,
                            ]}
                          >
                            {copy.all}
                          </Text>
                          <Text
                            style={[
                              styles.sideItemCount,
                              activeModule === 'all' && styles.sideItemCountActive,
                            ]}
                          >
                            {data.totalStudies}
                          </Text>
                        </TouchableOpacity>
                        {data.modules.map((m) => {
                          const isOn = activeModule === m.id;
                          return (
                            <TouchableOpacity
                              key={m.id}
                              onPress={() => selectModule(m.id)}
                              style={[styles.sideItem, isOn && styles.sideItemActive]}
                            >
                              <Text style={[styles.sideItemText, isOn && styles.sideItemTextActive]}>
                                {copy.moduleNames[m.id] || m.name}
                              </Text>
                              <Text style={[styles.sideItemCount, isOn && styles.sideItemCountActive]}>
                                {m.count}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {activeRuleText ? (
                  <View style={styles.ruleBanner}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.ruleLabel}>{copy.algorithmLabel}</Text>
                      <Text style={styles.ruleText}>{activeRuleText}</Text>
                    </View>
                  </View>
                ) : null}
              </View>

              {/* Lista bibliográfica acadêmica */}
              <ScrollView
                style={styles.list}
                contentContainerStyle={[styles.listContent, !isWide && styles.listContentMobile]}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
                {...(Platform.OS === 'web' ? ({ className: 'vc-science-scroll' } as any) : {})}
              >
                {loading ? (
                  <View style={styles.centerBox}>
                    <ActivityIndicator size="large" color={ACADEMIC_NAVY} />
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
                      activeOpacity={0.78}
                      style={styles.studyRow}
                    >
                      <Text style={styles.studyIndex}>{idx + 1}.</Text>
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={styles.studyTitle}>{s.title}</Text>
                        <Text style={styles.studyJournal}>
                          {s.firstAuthor ? `${s.firstAuthor} et al.  ·  ` : ''}
                          <Text style={{ fontStyle: 'italic' }}>{s.journal}</Text>
                          {`  (${s.year})`}
                        </Text>
                        <View style={styles.studyFoot}>
                          <Text style={styles.studyPmid}>PMID: {s.pmid}</Text>
                          {s.doi ? (
                            <Text style={styles.studyDoi} numberOfLines={1}>
                              DOI: {s.doi}
                            </Text>
                          ) : null}
                          <View style={{ flex: 1 }} />
                          <View style={styles.pubmedBtn}>
                            <Text style={styles.pubmedBtnText}>{copy.openPubMed}</Text>
                            <ExternalLink size={11} color={PUBMED_BLUE} strokeWidth={2.2} />
                          </View>
                        </View>
                      </View>
                    </TouchableOpacity>
                  ))
                )}
              </ScrollView>
            </View>
          </View>

          {/* Disclaimer de independência bibliográfica */}
          <View style={[styles.disclaimerBar, !isWide && styles.disclaimerBarMobile]}>
            <Text style={[styles.disclaimerText, !isWide && { fontSize: 10, lineHeight: 14 }]}>
              {copy.disclaimer}
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.74)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(6px)' } as any) : {}),
  },
  backdropMobile: {
    padding: 10,
  },
  sheet: {
    width: '100%',
    maxWidth: 960,
    height: '88%',
    maxHeight: '90%',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    overflow: 'hidden',
    ...(Platform.OS === 'web'
      ? ({
          height: '88vh',
          boxShadow: '0 24px 70px rgba(15, 23, 42, 0.34)',
        } as any)
      : {}),
  },
  sheetMobile: {
    height: '92%',
    maxHeight: '94%',
    ...(Platform.OS === 'web' ? ({ height: '92dvh', maxHeight: '94dvh' } as any) : {}),
  },
  topAccentBar: {
    height: 4,
    width: '100%',
    backgroundColor: ACADEMIC_NAVY,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    paddingHorizontal: 26,
    paddingTop: 20,
    paddingBottom: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderColor: '#E5E7EB',
  },
  headerMobile: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 10,
  },
  badgePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  badgeText: {
    color: PUBMED_BLUE,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  title: {
    color: '#111827',
    fontSize: 22,
    fontFamily: Fonts.display,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginTop: 2,
  },
  titleMobile: {
    fontSize: 18,
    marginTop: 0,
  },
  subtitle: {
    color: '#4B5563',
    fontSize: 13.5,
    fontFamily: Fonts.body,
    lineHeight: 20,
    maxWidth: 660,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 6,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodySplit: {
    flex: 1,
    flexDirection: 'row',
    minHeight: 0,
  },
  sidebar: {
    width: 236,
    backgroundColor: '#F7F8FA',
    borderRightWidth: 1,
    borderColor: '#E5E7EB',
    paddingVertical: 14,
    paddingHorizontal: 10,
    gap: 8,
  },
  sidebarHeading: {
    color: '#6B7280',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    paddingHorizontal: 10,
    marginBottom: 2,
  },
  sideItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 5,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  sideItemActive: {
    backgroundColor: '#E8EEF5',
    borderLeftColor: ACADEMIC_NAVY,
  },
  sideItemText: {
    flex: 1,
    color: '#374151',
    fontSize: 12.5,
    fontWeight: '600',
  },
  sideItemTextActive: {
    color: ACADEMIC_NAVY,
    fontWeight: '700',
  },
  sideItemCount: {
    color: '#6B7280',
    fontSize: 11,
    fontFamily: Fonts.mono,
    fontWeight: '600',
  },
  sideItemCountActive: {
    color: ACADEMIC_NAVY,
    fontWeight: '800',
  },
  mainCol: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
  },
  mobileSelectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  mobileSelectLabel: {
    color: '#6B7280',
    fontSize: 11,
    fontWeight: '700',
  },
  mobileSelectValue: {
    flex: 1,
    color: ACADEMIC_NAVY,
    fontSize: 12.5,
    fontWeight: '700',
  },
  mobileDropdownMenu: {
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    padding: 6,
    gap: 2,
  },
  controlsArea: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 10,
    borderBottomWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#F7F8FA',
  },
  controlsAreaMobile: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 8,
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
    gap: 9,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  searchInput: {
    flex: 1,
    color: '#111827',
    fontSize: 13.5,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
  },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 6,
    backgroundColor: '#EEF2F6',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  countPillText: {
    color: ACADEMIC_NAVY,
    fontSize: 12,
    fontWeight: '700',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  chipActive: {
    backgroundColor: ACADEMIC_NAVY,
    borderColor: ACADEMIC_NAVY,
  },
  chipText: {
    color: '#374151',
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  chipCount: {
    color: '#6B7280',
    fontSize: 11,
    fontFamily: Fonts.mono,
    fontWeight: '700',
  },
  chipCountActive: {
    color: '#BFDBFE',
  },
  ruleBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 4,
    backgroundColor: '#EFF4F9',
    borderLeftWidth: 3,
    borderLeftColor: PUBMED_BLUE,
  },
  ruleLabel: {
    color: ACADEMIC_NAVY,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.0,
  },
  ruleText: {
    color: '#1F2937',
    fontSize: 12.5,
    lineHeight: 18,
  },
  list: {
    flex: 1,
    minHeight: 0,
    backgroundColor: '#FFFFFF',
    ...(Platform.OS === 'web'
      ? ({
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          touchAction: 'pan-y',
          scrollbarWidth: 'thin',
          scrollbarColor: '#CBD5E1 #FFFFFF',
        } as any)
      : {}),
  },
  listContent: {
    paddingHorizontal: 26,
    paddingVertical: 6,
  },
  listContentMobile: {
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  centerBox: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 12,
  },
  centerText: {
    color: '#4B5563',
    fontSize: 14,
  },
  studyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: '#E5E7EB',
  },
  studyIndex: {
    width: 30,
    color: '#6B7280',
    fontSize: 12,
    fontFamily: Fonts.mono,
    fontWeight: '600',
    textAlign: 'right',
    marginTop: 2,
  },
  studyTitle: {
    color: PUBMED_BLUE,
    fontSize: 14.5,
    fontFamily: Fonts.body,
    fontWeight: '600',
    lineHeight: 21,
  },
  studyJournal: {
    color: '#374151',
    fontSize: 12.5,
    fontFamily: Fonts.body,
    lineHeight: 18,
  },
  studyFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 2,
  },
  studyPmid: {
    color: '#4B5563',
    fontSize: 11,
    fontFamily: Fonts.mono,
    fontWeight: '600',
  },
  studyDoi: {
    color: '#6B7280',
    fontSize: 11,
    fontFamily: Fonts.mono,
    maxWidth: 320,
  },
  pubmedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  pubmedBtnText: {
    color: PUBMED_BLUE,
    fontSize: 11,
    fontWeight: '700',
  },
  disclaimerBar: {
    paddingHorizontal: 26,
    paddingVertical: 11,
    borderTopWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#F7F8FA',
  },
  disclaimerBarMobile: {
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  disclaimerText: {
    color: '#6B7280',
    fontSize: 11,
    lineHeight: 16,
  },
});
