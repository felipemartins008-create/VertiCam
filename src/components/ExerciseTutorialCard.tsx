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
import {
  Play,
  Pause,
  AlertTriangle,
  X,
  Gauge,
} from 'lucide-react-native';
import { SupportedLanguage } from '../locales/appTranslations';
import {
  ExerciseGuideContent,
  getExerciseGuide,
} from '../data/exerciseGuides';

function isImageMediaUrl(url: string): boolean {
  return /\.(gif|webp|png|jpe?g)(\?.*)?$/i.test(url);
}

export const ExerciseMediaPreview: React.FC<{
  slug?: string;
  demoVideoUrl?: string | null;
  focusTag: string;
  compact?: boolean;
  language: SupportedLanguage;
}> = ({ slug, demoVideoUrl, focusTag, compact = false, language }) => {
  const isPt = language === 'pt';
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
  const stageHeight = compact ? 164 : 210;

  return (
    <View style={styles.mediaShell}>
      <View style={styles.mediaTopBar}>
        <View style={styles.focusTagPill}>
          <View style={styles.focusDot} />
          <Text style={styles.focusTagText} numberOfLines={1}>
            {focusTag}
          </Text>
        </View>
        <Text style={styles.mediaStatusLabel} numberOfLines={1}>
          {isPt ? 'ANATOMIA 3D' : '3D ANATOMY'}
        </Text>
      </View>

      {resolvedUrl && !mediaFailed ? (
        <View style={styles.studioFrame}>
          {isImg ? (
            <Image
              source={{ uri: resolvedUrl }}
              style={{ width: '100%', height: stageHeight, backgroundColor: '#FFFFFF' }}
              resizeMode="contain"
              onError={() => setMediaFailed(true)}
            />
          ) : Platform.OS === 'web' ? (
            <>
              <div
                style={{
                  width: '100%',
                  height: `${stageHeight}px`,
                  backgroundColor: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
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
              </div>
              <View style={styles.videoControlsRow}>
                <TouchableOpacity
                  style={styles.videoCtrlBtn}
                  onPress={togglePlay}
                  activeOpacity={0.8}
                >
                  {isPlaying ? (
                    <Pause size={12} color="#FAFAFA" />
                  ) : (
                    <Play size={12} color="#FAFAFA" fill="#FAFAFA" />
                  )}
                  <Text style={styles.videoCtrlText}>
                    {isPlaying ? (isPt ? 'Pausar' : 'Pause') : isPt ? 'Reproduzir' : 'Play'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.videoCtrlBtn, slowMo && styles.videoCtrlBtnActive]}
                  onPress={toggleSlowMo}
                  activeOpacity={0.8}
                >
                  <Gauge size={12} color={slowMo ? '#FFFFFF' : '#A1A1AA'} />
                  <Text style={[styles.videoCtrlText, slowMo && { color: '#FFFFFF' }]}>
                    {slowMo
                      ? isPt
                        ? '0.5× Lento'
                        : '0.5× Slow'
                      : isPt
                      ? '1.0× Normal'
                      : '1.0× Normal'}
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <View style={[styles.fallbackBox, { height: stageHeight }]}>
              <Text style={styles.fallbackText}>
                {isPt ? 'Demonstração 3D disponível no player web' : '3D demo available on web'}
              </Text>
            </View>
          )}
        </View>
      ) : (
        <View style={[styles.fallbackBox, { height: compact ? 88 : 112 }]}>
          <Text style={styles.fallbackText}>
            {isPt
              ? 'Siga os 3 passos técnicos abaixo para execução perfeita.'
              : 'Follow the 3 execution steps below for optimal technique.'}
          </Text>
        </View>
      )}
    </View>
  );
};

export const ExerciseGuideBody: React.FC<{
  slug: string;
  demoVideoUrl?: string | null;
  language: SupportedLanguage;
  compact?: boolean;
  hideMedia?: boolean;
}> = ({ slug, demoVideoUrl, language, compact = false, hideMedia = false }) => {
  const isPt = language === 'pt';
  const guide: ExerciseGuideContent = getExerciseGuide(slug, language);

  return (
    <View style={styles.guideBody}>
      {!hideMedia && (
        <ExerciseMediaPreview
          slug={slug}
          demoVideoUrl={demoVideoUrl}
          focusTag={guide.focusTag}
          compact={compact}
          language={language}
        />
      )}

      <View style={styles.stepsList}>
        {guide.steps.map((stepText, idx) => (
          <View key={idx} style={styles.stepItemRow}>
            <View style={styles.stepItemNum}>
              <Text style={styles.stepItemNumText}>{`0${idx + 1}`}</Text>
            </View>
            <Text style={styles.stepItemText}>{stepText}</Text>
          </View>
        ))}
      </View>

      <View style={styles.avoidBox}>
        <AlertTriangle size={14} color="#FBBF24" style={{ marginTop: 1 }} />
        <View style={{ flex: 1 }}>
          <Text style={styles.avoidLabel}>
            {isPt ? 'ERRO COMUM A EVITAR' : 'COMMON MISTAKE TO AVOID'}
          </Text>
          <Text style={styles.avoidText}>{guide.avoid}</Text>
        </View>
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

  return (
    <Modal visible={Boolean(exercise)} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable style={styles.modalSheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.modalEyebrow}>
                {isPt ? 'TÉCNICA DE EXECUÇÃO' : 'EXECUTION TECHNIQUE'}
              </Text>
              <Text style={styles.modalTitle}>{exercise.name}</Text>
              {exercise.rxLabel ? (
                <Text style={styles.modalRx}>{exercise.rxLabel}</Text>
              ) : null}
            </View>
            <TouchableOpacity style={styles.modalCloseBtn} onPress={onClose} activeOpacity={0.75}>
              <X size={16} color="#A1A1AA" />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: 12, paddingBottom: 4 }}
          >
            <ExerciseGuideBody
              slug={exercise.slug}
              demoVideoUrl={exercise.demoVideoUrl}
              language={language}
            />
          </ScrollView>

          <TouchableOpacity style={styles.modalDoneBtn} onPress={onClose} activeOpacity={0.86}>
            <Text style={styles.modalDoneBtnText}>{isPt ? 'ENTENDI' : 'GOT IT'}</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  guideBody: {
    gap: 12,
  },
  mediaShell: {
    backgroundColor: '#0A0A0E',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    overflow: 'hidden',
  },
  mediaTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#0D0D12',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.07)',
    gap: 8,
  },
  focusTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  focusDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#DC2626',
  },
  focusTagText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#E4E4E7',
    letterSpacing: 0.7,
  },
  mediaStatusLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 0.6,
    flexShrink: 0,
  },
  studioFrame: {
    width: '100%',
    backgroundColor: '#FFFFFF',
  },
  fallbackBox: {
    width: '100%',
    backgroundColor: '#0A0A0E',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  fallbackText: {
    fontSize: 12,
    color: '#71717A',
    textAlign: 'center',
    lineHeight: 17,
  },
  videoControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: '#0D0D12',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.07)',
  },
  videoCtrlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#16161D',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
  },
  videoCtrlBtnActive: {
    backgroundColor: '#B91C1C',
    borderColor: '#DC2626',
  },
  videoCtrlText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#D4D4D8',
  },
  stepsList: {
    gap: 8,
  },
  stepItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  stepItemNum: {
    width: 22,
    height: 22,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepItemNumText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#A1A1AA',
    fontVariant: ['tabular-nums'],
  },
  stepItemText: {
    flex: 1,
    fontSize: 12.5,
    color: '#D4D4D8',
    lineHeight: 18,
  },
  avoidBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: 'rgba(245, 158, 11, 0.07)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.22)',
  },
  avoidLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#FBBF24',
    letterSpacing: 0.7,
    marginBottom: 2,
  },
  avoidText: {
    fontSize: 12,
    color: '#D4D4D8',
    lineHeight: 17,
  },

  // Executive Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 348,
    maxHeight: '88%',
    backgroundColor: '#111116',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  modalEyebrow: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#DC2626',
    letterSpacing: 1,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FAFAFA',
    letterSpacing: -0.3,
  },
  modalRx: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#A1A1AA',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#18181F',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalDoneBtn: {
    height: 46,
    borderRadius: 12,
    backgroundColor: '#B91C1C',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalDoneBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.8,
  },
});
