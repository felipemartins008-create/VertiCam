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
import { Play, Pause, X } from 'lucide-react-native';
import { SupportedLanguage } from '../locales/appTranslations';
import { ExerciseGuideContent, getExerciseGuide } from '../data/exerciseGuides';

function isImageMediaUrl(url: string): boolean {
  return /\.(gif|webp|png|jpe?g)(\?.*)?$/i.test(url);
}

/**
 * Miniatura 3D limpa (54×54) para listas minimalistas (Prescrição do Dia)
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
          src={resolvedUrl}
          autoPlay
          loop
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
 * Palco 3D Full-Bleed estilo Apple Fitness+ / Whoop:
 * Sem barras grossas em cima nem embaixo — controles em vidro fosco flutuando discretamente nos cantos.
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
  tag,
  tagAccent = 'crimson',
  height = 188,
  language,
  topRightElement,
}) => {
  const fallbackUrl = slug ? getExerciseGuide(slug, language).defaultVideoUrl : null;
  const resolvedUrl =
    demoVideoUrl && demoVideoUrl.trim().length > 0 ? demoVideoUrl.trim() : fallbackUrl;

  const [mediaFailed, setMediaFailed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [slowMo, setSlowMo] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    setMediaFailed(false);
    setSlowMo(false);
    setIsPlaying(true);
    const v = videoRef.current;
    if (v) {
      v.playbackRate = 1.0;
      v.muted = true;
      v.play().catch(() => {});
    }
  }, [resolvedUrl]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setIsPlaying(true);
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const toggleSlowMo = () => {
    const v = videoRef.current;
    if (!v) return;
    const next = !slowMo;
    v.playbackRate = next ? 0.5 : 1.0;
    setSlowMo(next);
  };

  const isImg = Boolean(resolvedUrl && isImageMediaUrl(resolvedUrl));
  const dotColor =
    tagAccent === 'emerald' ? '#10B981' : tagAccent === 'neutral' ? '#A1A1AA' : '#DC2626';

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
            ref={videoRef}
            src={resolvedUrl}
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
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

      {/* Pill flutuante superior esquerda (discreta em vidro fosco escuro) */}
      {tag ? (
        <View style={styles.floatingTag}>
          <View style={[styles.floatingDot, { backgroundColor: dotColor }]} />
          <Text style={styles.floatingTagText}>{tag}</Text>
        </View>
      ) : null}

      {/* Elemento opcional superior direito (ex.: botão X do modal) */}
      {topRightElement ? <View style={styles.floatingTopRight}>{topRightElement}</View> : null}

      {/* Controles minimalistas flutuantes inferior direito (0.5× + Pausar) */}
      {resolvedUrl && !mediaFailed && !isImg && Platform.OS === 'web' && (
        <View style={styles.floatingControls}>
          <TouchableOpacity
            style={[styles.glassPillBtn, slowMo && styles.glassPillBtnActive]}
            onPress={toggleSlowMo}
            activeOpacity={0.82}
          >
            <Text style={styles.glassPillText}>{slowMo ? '0.5×' : '1×'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.glassIconBtn}
            onPress={togglePlay}
            activeOpacity={0.82}
          >
            {isPlaying ? (
              <Pause size={12} color="#FFFFFF" />
            ) : (
              <Play size={12} color="#FFFFFF" fill="#FFFFFF" />
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};

/**
 * 3 micro-dicas ultra escaneáveis + 1 linha discreta de "Evite" (zero paredes de texto)
 */
export const ExerciseCueList: React.FC<{
  slug: string;
  language: SupportedLanguage;
  accent?: 'crimson' | 'emerald';
}> = ({ slug, language, accent = 'crimson' }) => {
  const isPt = language === 'pt';
  const guide: ExerciseGuideContent = getExerciseGuide(slug, language);
  const dotColor = accent === 'emerald' ? '#34D399' : '#DC2626';

  return (
    <View style={styles.cueBlock}>
      {guide.steps.map((line, idx) => (
        <View key={idx} style={styles.cueRow}>
          <View style={[styles.cueBulletDot, { backgroundColor: dotColor }]} />
          <Text style={styles.cueLineText}>{line}</Text>
        </View>
      ))}
      <View style={styles.avoidInlineRow}>
        <Text style={styles.avoidInlineLabel}>{isPt ? 'Evite:' : 'Avoid:'}</Text>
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
  const isPt = language === 'pt';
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
              <Text style={styles.modalDoneBtnText}>{isPt ? 'ENTENDI' : 'GOT IT'}</Text>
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
    backgroundColor: '#B91C1C',
  },
  glassPillText: {
    fontSize: 10.5,
    fontWeight: '800',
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
    backgroundColor: '#111116',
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
    fontSize: 17,
    fontWeight: '800',
    color: '#FAFAFA',
    letterSpacing: -0.3,
  },
  modalRx: {
    fontSize: 12,
    fontWeight: '600',
    color: '#A1A1AA',
  },
  modalDoneBtn: {
    height: 46,
    borderRadius: 13,
    backgroundColor: '#B91C1C',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  modalDoneBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.8,
  },
});
