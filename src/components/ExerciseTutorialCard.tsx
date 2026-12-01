import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Pressable,
  ScrollView,
  Platform,
  Image,
} from 'react-native';
import { X } from 'lucide-react-native';
import { Fonts } from '../theme/colors';
import { SupportedLanguage } from '../locales/appTranslations';
import { ExerciseGuideContent, getExerciseGuide } from '../data/exerciseGuides';

function isImageMediaUrl(url: string): boolean {
  return /\.(gif|webp|png|jpe?g)(\?.*)?$/i.test(url);
}

/**
 * Garante atributos obrigatórios no DOM para autoplay silencioso no iOS Safari / PWA.
 * O React não serializa o atributo HTML `muted` nem `webkit-playsinline` na montagem inicial,
 * o que faz o Safari congelar vídeos dentro de Modais.
 */
function applyIosVideoAttributes(v: HTMLVideoElement | null) {
  if (!v) return;
  v.defaultMuted = true;
  v.muted = true;
  v.playsInline = true;
  v.setAttribute('muted', '');
  v.setAttribute('playsinline', 'true');
  v.setAttribute('webkit-playsinline', 'true');
}

/**
 * Miniatura 3D limpa (54×54) para listas minimalistas (Prescrição do Dia).
 * Renderiza um frame nítido em #t=0.45 sem ocupar decodificadores ativos do iOS Safari
 * (evita congelar o vídeo principal quando o Modal 3D abre por cima).
 */
export const ExerciseThumb: React.FC<{
  slug: string;
  demoVideoUrl?: string | null;
  language: SupportedLanguage;
  size?: number;
}> = ({ slug, demoVideoUrl, language, size = 54 }) => {
  const fallbackUrl = getExerciseGuide(slug, language).defaultVideoUrl;
  const resolvedUrl =
    demoVideoUrl && demoVideoUrl.trim().length > 0 ? demoVideoUrl.trim() : fallbackUrl;
  const isImg = isImageMediaUrl(resolvedUrl);
  const posterSrc = resolvedUrl.includes('#') ? resolvedUrl : `${resolvedUrl}#t=0.45`;

  return (
    <View style={[styles.thumbBox, { width: size, height: size, borderRadius: 12 }]}>
      {isImg ? (
        <Image
          source={{ uri: resolvedUrl }}
          style={{ width: size, height: size }}
          resizeMode="contain"
        />
      ) : Platform.OS === 'web' ? (
        <video
          ref={applyIosVideoAttributes}
          src={posterSrc}
          muted
          playsInline
          preload="metadata"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            display: 'block',
            backgroundColor: '#FFFFFF',
            pointerEvents: 'none',
          }}
        />
      ) : null}
    </View>
  );
};

/**
 * Palco 3D Full-Bleed 100% limpo — sem badges nem controles sobre o vídeo.
 * Reprodução blindada para iOS Safari / PWA (inclusive dentro de <Modal>).
 */
export const ExerciseMediaHero: React.FC<{
  slug?: string;
  demoVideoUrl?: string | null;
  tag?: string;
  tagAccent?: 'crimson' | 'emerald' | 'neutral';
  height?: number;
  language: SupportedLanguage;
  topRightElement?: React.ReactNode;
}> = ({
  slug,
  demoVideoUrl,
  height = 188,
  language,
  topRightElement,
}) => {
  const fallbackUrl = slug ? getExerciseGuide(slug, language).defaultVideoUrl : null;
  const resolvedUrl =
    demoVideoUrl && demoVideoUrl.trim().length > 0 ? demoVideoUrl.trim() : fallbackUrl;

  const [mediaFailed, setMediaFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const tryPlayVideo = () => {
    const v = videoRef.current;
    if (!v) return;
    applyIosVideoAttributes(v);
    v.loop = true;
    v.setAttribute('autoplay', '');
    if (v.paused) {
      const p = v.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    }
  };

  useEffect(() => {
    setMediaFailed(false);
    const v = videoRef.current;
    if (v) {
      applyIosVideoAttributes(v);
      v.loop = true;
      v.setAttribute('autoplay', '');
      if (v.readyState === 0) {
        try {
          v.load();
        } catch {}
      }
      tryPlayVideo();
    }

    // Retentativas após a animação de abertura do Modal no iOS Safari / WKWebView
    const t1 = setTimeout(tryPlayVideo, 120);
    const t2 = setTimeout(tryPlayVideo, 380);

    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        tryPlayVideo();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }, [resolvedUrl]);

  const isImg = Boolean(resolvedUrl && isImageMediaUrl(resolvedUrl));

  return (
    <View style={[styles.heroStage, { height }]}>
      {resolvedUrl && !mediaFailed ? (
        isImg ? (
          <Image
            source={{ uri: resolvedUrl }}
            style={{ width: '100%', height }}
            resizeMode="contain"
            onError={() => setMediaFailed(true)}
          />
        ) : Platform.OS === 'web' ? (
          <video
            key={resolvedUrl}
            ref={(el) => {
              videoRef.current = el;
              applyIosVideoAttributes(el);
            }}
            src={resolvedUrl}
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            onLoadedMetadata={tryPlayVideo}
            onLoadedData={tryPlayVideo}
            onCanPlay={tryPlayVideo}
            onEnded={() => {
              const v = videoRef.current;
              if (v) {
                v.currentTime = 0;
                tryPlayVideo();
              }
            }}
            onClick={tryPlayVideo}
            onTouchStart={tryPlayVideo}
            onError={() => setMediaFailed(true)}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              display: 'block',
              backgroundColor: '#FFFFFF',
            }}
          />
        ) : null
      ) : null}

      {/* Apenas o botão X quando exibido dentro do modal */}
      {topRightElement ? <View style={styles.floatingTopRight}>{topRightElement}</View> : null}
    </View>
  );
};

/**
 * 3 micro-dicas ultra escaneáveis + 1 linha discreta de "Evite" (zero paredes de texto)
 */
const CUE_UI_LABELS: Record<SupportedLanguage, { avoid: string; gotIt: string }> = {
  pt: { avoid: 'Evite:', gotIt: 'ENTENDI' },
  it: { avoid: 'Evita:', gotIt: 'HO CAPITO' },
  en: { avoid: 'Avoid:', gotIt: 'GOT IT' },
  es: { avoid: 'Evita:', gotIt: 'ENTENDIDO' },
  fr: { avoid: 'À éviter :', gotIt: 'COMPRIS' },
  de: { avoid: 'Vermeide:', gotIt: 'VERSTANDEN' },
  pl: { avoid: 'Unikaj:', gotIt: 'ROZUMIEM' },
  tr: { avoid: 'Kaçın:', gotIt: 'ANLADIM' },
  ru: { avoid: 'Избегайте:', gotIt: 'ПОНЯТНО' },
  ja: { avoid: '注意点:', gotIt: '了解' },
  ko: { avoid: '주의:', gotIt: '확인' },
};

export const ExerciseCueList: React.FC<{
  slug: string;
  language: SupportedLanguage;
  accent?: 'crimson' | 'emerald';
}> = ({ slug, language, accent = 'crimson' }) => {
  const ui = CUE_UI_LABELS[language] || CUE_UI_LABELS.en;
  const guide: ExerciseGuideContent = getExerciseGuide(slug, language);
  const dotColor = accent === 'emerald' ? '#34D399' : '#E61E2A';

  return (
    <View style={styles.cueBlock}>
      {guide.steps.map((line, idx) => (
        <View key={idx} style={styles.cueRow}>
          <View style={[styles.cueBulletDot, { backgroundColor: dotColor }]} />
          <Text style={styles.cueLineText}>{line}</Text>
        </View>
      ))}
      <View style={styles.avoidInlineRow}>
        <Text style={styles.avoidInlineLabel}>{ui.avoid}</Text>
        <Text style={styles.avoidInlineText}>{guide.avoid}</Text>
      </View>
    </View>
  );
};

export interface InspectedExerciseInfo {
  slug: string;
  name: string;
  rxLabel?: string;
  demoVideoUrl?: string | null;
}

export const ExerciseTutorialModal: React.FC<{
  exercise: InspectedExerciseInfo | null;
  language: SupportedLanguage;
  onClose: () => void;
}> = ({ exercise, language, onClose }) => {
  const ui = CUE_UI_LABELS[language] || CUE_UI_LABELS.en;
  if (!exercise) return null;
  const guide = getExerciseGuide(exercise.slug, language);

  return (
    <Modal visible={Boolean(exercise)} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable style={styles.modalSheet} onPress={(e) => e.stopPropagation()}>
          {/* Palco 3D Full-Bleed no topo do modal */}
          <ExerciseMediaHero
            slug={exercise.slug}
            demoVideoUrl={exercise.demoVideoUrl}
            tag={guide.focusTag}
            height={210}
            language={language}
            topRightElement={
              <TouchableOpacity
                style={styles.glassIconBtn}
                onPress={onClose}
                activeOpacity={0.8}
              >
                <X size={15} color="#FFFFFF" />
              </TouchableOpacity>
            }
          />

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.modalBody}
          >
            <View style={{ gap: 2 }}>
              <Text style={styles.modalTitle}>{exercise.name}</Text>
              {exercise.rxLabel ? (
                <Text style={styles.modalRx}>{exercise.rxLabel}</Text>
              ) : null}
            </View>

            <ExerciseCueList slug={exercise.slug} language={language} />

            <TouchableOpacity style={styles.modalDoneBtn} onPress={onClose} activeOpacity={0.86}>
              <Text style={styles.modalDoneBtnText}>{ui.gotIt}</Text>
            </TouchableOpacity>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  thumbBox: {
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  heroStage: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    position: 'relative',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingTag: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(9, 9, 13, 0.78)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  floatingDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  floatingTagText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#FAFAFA',
    letterSpacing: 0.7,
  },
  floatingTopRight: {
    position: 'absolute',
    top: 10,
    right: 10,
  },
  floatingControls: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  glassPillBtn: {
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(9, 9, 13, 0.76)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glassPillBtnActive: {
    backgroundColor: '#E61E2A',
  },
  glassPillText: {
    fontFamily: Fonts.mono,
    fontSize: 10.5,
    fontWeight: '700',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  glassIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(9, 9, 13, 0.76)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Minimalist 1-line Cues
  cueBlock: {
    gap: 7,
  },
  cueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  cueBulletDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    flexShrink: 0,
  },
  cueLineText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    color: '#E4E4E7',
    lineHeight: 18,
  },
  avoidInlineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
    paddingTop: 5,
    marginTop: 2,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  avoidInlineLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#F59E0B',
  },
  avoidInlineText: {
    flex: 1,
    fontSize: 11.5,
    color: '#A1A1AA',
    lineHeight: 16,
  },

  // Full-Bleed Executive Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.84)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 344,
    maxHeight: '86%',
    backgroundColor: '#18181B',
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  modalBody: {
    padding: 18,
    gap: 14,
  },
  modalTitle: {
    fontFamily: Fonts.display,
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  modalRx: {
    fontFamily: Fonts.mono,
    fontSize: 12,
    fontWeight: '600',
    color: '#A1A1AA',
  },
  modalDoneBtn: {
    height: 46,
    borderRadius: 13,
    backgroundColor: '#E61E2A',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  modalDoneBtnText: {
    fontFamily: Fonts.display,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.8,
  },
});
