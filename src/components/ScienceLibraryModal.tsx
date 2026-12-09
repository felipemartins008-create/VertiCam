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
import { BookOpen, ExternalLink, Search, X } from 'lucide-react-native';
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
    disclaimer: string;
    moduleNames: Record<string, string>;
  }
> = {
  pt: {
    badge: 'BASE CIENTÍFICA AUDITÁVEL · PUBMED',
    title: '380 Estudos Revisados por Pares',
    subtitle:
      'Cada regra do algoritmo do VertiCam é fundamentada em literatura científica real. Clique em qualquer artigo para conferir no PubMed.',
    all: 'Todos (380)',
    searchPlaceholder: 'Buscar por tema, revista, ano ou PMID…',
    loading: 'Carregando base científica…',
    error: 'Não foi possível carregar os estudos agora. Tente novamente.',
    showing: 'Mostrando {{n}} estudos',
    openPubMed: 'Abrir no PubMed',
    disclaimer:
      'Referências públicas da literatura científica que fundamentam os métodos do algoritmo. A listagem não implica afiliação ou endosso dos autores, instituições ou periódicos ao VertiCam.',
    moduleNames: {
      opl_power_load: 'Carga Ótima OPL (50)',
      vbt_velocity_loss: 'VBT e Corte 10% (65)',
      cmj_cns_readiness: 'SNC & CMJ (65)',
      fv_profile_eur: 'Força-Velocidade & EUR (60)',
      camera_flight_time: 'Câmera & Tempo de Voo (40)',
      patellar_tendon_isometrics: 'Tendão Patelar (50)',
      volleyball_plyometrics: 'Vôlei & Pliometria (50)',
    },
  },
  it: {
    badge: 'BASE SCIENTIFICA VERIFICABILE · PUBMED',
    title: '380 Studi Peer-Reviewed',
    subtitle:
      'Ogni regola dell’algoritmo VertiCam nasce dalla letteratura scientifica reale. Tocca qualsiasi studio per verificarlo su PubMed.',
    all: 'Tutti (380)',
    searchPlaceholder: 'Cerca per tema, rivista, anno o PMID…',
    loading: 'Caricamento studi scientifici…',
    error: 'Impossibile caricare gli studi ora. Riprova.',
    showing: '{{n}} studi visualizzati',
    openPubMed: 'Apri su PubMed',
    disclaimer:
      'Riferimenti pubblici della letteratura scientifica alla base dei metodi dell’algoritmo. L’elenco non implica affiliazione o approvazione da parte degli autori, degli istituti o delle riviste verso VertiCam.',
    moduleNames: {
      opl_power_load: 'Carico Ottimale OPL (50)',
      vbt_velocity_loss: 'VBT & Soglia 10% (65)',
      cmj_cns_readiness: 'SNC & CMJ (65)',
      fv_profile_eur: 'Profilo F-V & EUR (60)',
      camera_flight_time: 'Fotocamera & Tempo di Volo (40)',
      patellar_tendon_isometrics: 'Tendine Rotuleo (50)',
      volleyball_plyometrics: 'Pallavolo & Pliometria (50)',
    },
  },
  en: {
    badge: 'VERIFIABLE SCIENCE LIBRARY · PUBMED',
    title: '380 Peer-Reviewed Studies',
    subtitle:
      'Every rule in the VertiCam algorithm is grounded in real sports science literature. Click any paper to verify it directly on PubMed.',
    all: 'All (380)',
    searchPlaceholder: 'Search by topic, journal, year, or PMID…',
    loading: 'Loading scientific library…',
    error: 'Could not load studies right now. Please try again.',
    showing: 'Showing {{n}} studies',
    openPubMed: 'View on PubMed',
    disclaimer:
      'Public peer-reviewed references underlying the algorithm’s methods. Listing these studies does not imply affiliation with or endorsement by the authors, institutions, or journals.',
    moduleNames: {
      opl_power_load: 'Optimum Power Load (50)',
      vbt_velocity_loss: 'VBT & 10% Cutoff (65)',
      cmj_cns_readiness: 'CNS & CMJ Readiness (65)',
      fv_profile_eur: 'Force-Velocity & EUR (60)',
      camera_flight_time: 'Camera & Flight Time (40)',
      patellar_tendon_isometrics: 'Patellar Tendon (50)',
      volleyball_plyometrics: 'Volleyball & Plyometrics (50)',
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
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.badgeRow}>
                <BookOpen size={13} color={Colors.primary} strokeWidth={2.5} />
                <Text style={styles.badgeText}>{copy.badge}</Text>
              </View>
              <Text style={styles.title}>{copy.title}</Text>
              <Text style={styles.subtitle}>{copy.subtitle}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.8}>
              <X size={20} color={Colors.textPrimary} strokeWidth={2.4} />
            </TouchableOpacity>
          </View>

          {/* Search */}
          <View style={styles.searchWrap}>
            <Search size={16} color={Colors.textMuted} />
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

          {/* Module Filter Chips */}
          {data ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipsScroll}
              contentContainerStyle={styles.chipsContent}
            >
              <TouchableOpacity
                onPress={() => setActiveModule('all')}
                style={[styles.chip, activeModule === 'all' && styles.chipActive]}
              >
                <Text style={[styles.chipText, activeModule === 'all' && styles.chipTextActive]}>
                  {copy.all}
                </Text>
              </TouchableOpacity>
              {data.modules.map((m) => {
                const isOn = activeModule === m.id;
                return (
                  <TouchableOpacity
                    key={m.id}
                    onPress={() => setActiveModule(m.id)}
                    style={[styles.chip, isOn && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, isOn && styles.chipTextActive]}>
                      {copy.moduleNames[m.id] || m.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : null}

          {/* Count bar */}
          {data && !loading ? (
            <View style={styles.countBar}>
              <Text style={styles.countText}>
                {copy.showing.replace('{{n}}', String(filteredStudies.length))}
              </Text>
            </View>
          ) : null}

          {/* Body */}
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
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
                  activeOpacity={0.85}
                  style={styles.studyCard}
                >
                  <View style={styles.studyTop}>
                    <Text style={styles.studyIndex}>#{String(idx + 1).padStart(3, '0')}</Text>
                    <Text style={styles.studyYear}>{s.year}</Text>
                    <Text style={styles.studyPmid}>PMID {s.pmid}</Text>
                    <View style={{ flex: 1 }} />
                    <ExternalLink size={14} color={Colors.textMuted} />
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
    backgroundColor: 'rgba(0, 0, 0, 0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 760,
    maxHeight: '90%',
    backgroundColor: '#111114',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#27272A',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderColor: '#1E1E22',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  badgeText: {
    color: Colors.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  title: {
    color: Colors.textPrimary,
    fontSize: 22,
    fontFamily: Fonts.display,
    fontWeight: '900',
    marginTop: 2,
  },
  subtitle: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#1C1C21',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 20,
    marginTop: 14,
    paddingHorizontal: 14,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: '#27272A',
  },
  searchInput: {
    flex: 1,
    color: Colors.textPrimary,
    fontSize: 14,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
  },
  chipsScroll: {
    maxHeight: 48,
    marginTop: 12,
  },
  chipsContent: {
    paddingHorizontal: 20,
    gap: 8,
    alignItems: 'center',
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: '#27272A',
  },
  chipActive: {
    backgroundColor: 'rgba(230, 30, 42, 0.16)',
    borderColor: Colors.primary,
  },
  chipText: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  countBar: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 6,
  },
  countText: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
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
    backgroundColor: '#18181B',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#242429',
    gap: 6,
  },
  studyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  studyIndex: {
    color: Colors.primary,
    fontSize: 11,
    fontFamily: Fonts.mono,
    fontWeight: '700',
  },
  studyYear: {
    color: '#38BDF8',
    fontSize: 11,
    fontFamily: Fonts.mono,
    fontWeight: '700',
  },
  studyPmid: {
    color: Colors.textMuted,
    fontSize: 11,
    fontFamily: Fonts.mono,
    fontWeight: '500',
  },
  studyTitle: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  studyMeta: {
    color: Colors.textMuted,
    fontSize: 12,
  },
  disclaimerBar: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderColor: '#1E1E22',
    backgroundColor: '#0C0C0F',
  },
  disclaimerText: {
    color: Colors.textMuted,
    fontSize: 11,
    lineHeight: 16,
  },
});
