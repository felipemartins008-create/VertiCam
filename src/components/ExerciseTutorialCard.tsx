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
} from 'react-native';
import Svg, {
  Path,
  Circle,
  Line,
  Rect,
  G,
  Text as SvgText,
} from 'react-native-svg';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  AlertTriangle,
  X,
  Gauge,
} from 'lucide-react-native';
import { SupportedLanguage } from '../locales/appTranslations';
import {
  ExerciseGuideContent,
  ExerciseVisualKey,
  getExerciseGuide,
} from '../data/exerciseGuides';

/**
 * Diagrama biomecânico vetorial minimalista (estética Matte Obsidian + Crimson)
 * Exibido automaticamente enquanto o vídeo real (demo_video_url) ainda não foi vinculado no Supabase.
 */
const BiomechanicalSchematic: React.FC<{
  visual: ExerciseVisualKey;
  compact?: boolean;
}> = ({ visual, compact }) => {
  const height = compact ? 116 : 148;
  const accent = '#DC2626';
  const emerald = '#34D399';
  const figure = '#E4E4E7';
  const muted = '#52525B';

  const renderFigure = () => {
    switch (visual) {
      case 'mobility':
        return (
          <G>
            {/* Solo */}
            <Line x1="40" y1="98" x2="240" y2="98" stroke={muted} strokeWidth="1.5" strokeDasharray="4 4" />
            {/* Silhueta avanço de tornozelo + arco de mobilidade */}
            <Circle cx="132" cy="34" r="7" fill={figure} />
            <Path d="M132 42 L126 66 L154 72 L162 96" stroke={figure} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d="M126 66 L102 84 L96 96" stroke={figure} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            {/* Arco de avanço do joelho sobre o pé */}
            <Path d="M150 62 Q168 62 174 78" stroke={emerald} strokeWidth="2.2" strokeLinecap="round" fill="none" />
            <Path d="M170 75 L175 79 L177 72" stroke={emerald} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            {/* Indicador calcanhar fixo */}
            <Circle cx="158" cy="96" r="3" fill={emerald} />
            <SvgText x="184" y="68" fill={emerald} fontSize="9" fontWeight="700">
              10× / LADO
            </SvgText>
          </G>
        );

      case 'wall_sit':
        return (
          <G>
            {/* Parede + Solo */}
            <Line x1="88" y1="18" x2="88" y2="98" stroke="#71717A" strokeWidth="3" />
            <Line x1="88" y1="98" x2="215" y2="98" stroke={muted} strokeWidth="1.5" strokeDasharray="4 4" />
            {/* Atleta encostado na parede a 60° */}
            <Circle cx="99" cy="34" r="7" fill={figure} />
            <Path d="M98 42 L98 66 L138 74 L146 96" stroke={figure} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            {/* Arco de ângulo 60° no joelho */}
            <Path d="M126 72 Q132 82 142 82" stroke={emerald} strokeWidth="2" fill="none" />
            <Circle cx="138" cy="74" r="3.5" fill={emerald} />
            <SvgText x="156" y="64" fill={emerald} fontSize="11" fontWeight="800">
              ~60°
            </SvgText>
            <SvgText x="156" y="77" fill="#A1A1AA" fontSize="8.5" fontWeight="600">
              ISOMETRIA
            </SvgText>
          </G>
        );

      case 'pogo':
        return (
          <G>
            <Line x1="40" y1="98" x2="240" y2="98" stroke={muted} strokeWidth="1.5" strokeDasharray="4 4" />
            {/* Atleta rígido saltando na ponta dos pés */}
            <Circle cx="122" cy="24" r="6.5" fill={figure} />
            <Path d="M122 32 L122 58 L119 80" stroke={figure} strokeWidth="3" strokeLinecap="round" fill="none" />
            <Path d="M122 58 L126 80" stroke={figure} strokeWidth="3" strokeLinecap="round" fill="none" />
            {/* Mola elástica sob o pé */}
            <Path d="M116 85 L128 88 L116 91 L128 94 L122 97" stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            {/* Setas rápidas cima/baixo */}
            <Path d="M158 76 L158 34 M153 40 L158 33 L163 40" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <SvgText x="172" y="52" fill="#FAFAFA" fontSize="9.5" fontWeight="800">
              CONTATO
            </SvgText>
            <SvgText x="172" y="64" fill={accent} fontSize="9.5" fontWeight="800">
              MÍNIMO
            </SvgText>
          </G>
        );

      case 'drop_jump':
        return (
          <G>
            <Line x1="40" y1="98" x2="240" y2="98" stroke={muted} strokeWidth="1.5" strokeDasharray="4 4" />
            {/* Degrau baixo 20-35cm */}
            <Rect x="54" y="72" width="46" height="26" rx="3" fill="#18181F" stroke="#52525B" strokeWidth="1.5" />
            <SvgText x="62" y="88" fill="#A1A1AA" fontSize="8" fontWeight="700">
              25 cm
            </SvgText>
            {/* Trajetória desce → rebote imediato */}
            <Path d="M100 68 Q126 70 136 96" stroke="#A1A1AA" strokeWidth="2" strokeDasharray="3 3" fill="none" />
            <Path d="M136 96 L154 28" stroke={accent} strokeWidth="2.5" strokeLinecap="round" fill="none" />
            <Path d="M148 34 L154 27 L159 35" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            {/* Atleta no pico do rebote */}
            <Circle cx="182" cy="28" r="6.5" fill={figure} />
            <Path d="M182 36 L182 60 L176 78 M182 60 L188 78" stroke={figure} strokeWidth="2.8" strokeLinecap="round" fill="none" />
          </G>
        );

      case 'sj_pause':
        return (
          <G>
            <Line x1="40" y1="98" x2="240" y2="98" stroke={muted} strokeWidth="1.5" strokeDasharray="4 4" />
            {/* Atleta estático a 90° */}
            <Circle cx="108" cy="40" r="6.5" fill={figure} />
            <Path d="M108 48 L100 72 L126 74 L128 96" stroke={figure} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            {/* Marcador 90° + Pausa 2s */}
            <Circle cx="126" cy="74" r="3.5" fill={accent} />
            <SvgText x="148" y="54" fill={accent} fontSize="11" fontWeight="800">
              PAUSA 2s
            </SvgText>
            <SvgText x="148" y="67" fill="#A1A1AA" fontSize="8.5" fontWeight="600">
              90° → EXPLODE
            </SvgText>
            {/* Seta vertical */}
            <Path d="M108 30 L108 14 M104 19 L108 13 L112 19" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </G>
        );

      case 'split_jump':
        return (
          <G>
            <Line x1="40" y1="98" x2="240" y2="98" stroke={muted} strokeWidth="1.5" strokeDasharray="4 4" />
            {/* Base alternada em salto */}
            <Circle cx="126" cy="26" r="6.5" fill={figure} />
            <Path d="M126 34 L126 58 L146 70 L146 86" stroke={figure} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d="M126 58 L106 72 L96 86" stroke={figure} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d="M170 76 L170 30 M165 36 L170 29 L175 36" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <SvgText x="182" y="56" fill="#FAFAFA" fontSize="9" fontWeight="800">
              UNILATERAL
            </SvgText>
          </G>
        );

      case 'approach':
        return (
          <G>
            <Line x1="40" y1="98" x2="240" y2="98" stroke={muted} strokeWidth="1.5" strokeDasharray="4 4" />
            {/* 2 passos horizontais convertendo para vertical */}
            <Path d="M56 94 L126 94" stroke="#A1A1AA" strokeWidth="2" strokeDasharray="4 3" />
            <Path d="M126 94 Q142 92 152 24" stroke={accent} strokeWidth="2.6" strokeLinecap="round" fill="none" />
            <Path d="M146 31 L152 23 L157 32" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Circle cx="182" cy="24" r="6.5" fill={figure} />
            <Path d="M182 32 L182 58 L175 78 M182 58 L189 78 M182 38 L172 16 M182 38 L192 16" stroke={figure} strokeWidth="2.6" strokeLinecap="round" fill="none" />
            <SvgText x="60" y="84" fill="#A1A1AA" fontSize="8.5" fontWeight="700">
              2 PASSOS
            </SvgText>
          </G>
        );

      case 'barbell_jump':
      case 'dumbbell_jump':
      case 'homemade_jump':
        return (
          <G>
            {/* Solo + Linha alvo ~20 cm */}
            <Line x1="40" y1="98" x2="240" y2="98" stroke={muted} strokeWidth="1.5" strokeDasharray="4 4" />
            <Line x1="72" y1="76" x2="210" y2="76" stroke={accent} strokeWidth="1.2" strokeDasharray="3 3" opacity={0.85} />
            <SvgText x="176" y="71" fill={accent} fontSize="9.5" fontWeight="800">
              ~20 CM
            </SvgText>

            {/* Atleta em voo */}
            <Circle cx="122" cy="24" r="6.5" fill={figure} />
            <Path d="M122 32 L122 56 L114 75 M122 56 L130 75" stroke={figure} strokeWidth="3" strokeLinecap="round" fill="none" />

            {/* Equipamento específico */}
            {visual === 'barbell_jump' && (
              <G>
                <Line x1="94" y1="36" x2="150" y2="36" stroke={accent} strokeWidth="3" strokeLinecap="round" />
                <Rect x="90" y="30" width="5" height="12" rx="1.5" fill={accent} />
                <Rect x="149" y="30" width="5" height="12" rx="1.5" fill={accent} />
              </G>
            )}
            {visual === 'dumbbell_jump' && (
              <G>
                <Path d="M122 36 L108 54 M122 36 L136 54" stroke={figure} strokeWidth="2.4" strokeLinecap="round" />
                <Rect x="102" y="53" width="10" height="5" rx="2" fill={accent} />
                <Rect x="132" y="53" width="10" height="5" rx="2" fill={accent} />
              </G>
            )}
            {visual === 'homemade_jump' && (
              <G>
                <Rect x="110" y="34" width="10" height="18" rx="3" fill={accent} opacity={0.9} />
                <Path d="M122 36 L134 50" stroke={figure} strokeWidth="2.4" strokeLinecap="round" />
              </G>
            )}

            {/* Seta explosão vertical */}
            <Path d="M78 92 L78 36 M73 42 L78 35 L83 42" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </G>
        );

      case 'cmj_submax':
      case 'rebound':
      case 'free_cmj':
      default:
        return (
          <G>
            <Line x1="40" y1="98" x2="240" y2="98" stroke={muted} strokeWidth="1.5" strokeDasharray="4 4" />
            <Circle cx="124" cy="24" r="6.5" fill={figure} />
            <Path d="M124 32 L124 58 L116 78 M124 58 L132 78" stroke={figure} strokeWidth="3" strokeLinecap="round" fill="none" />
            {/* Mãos na cintura */}
            <Path d="M124 38 L112 48 L120 55 M124 38 L136 48 L128 55" stroke={figure} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d="M164 84 L164 26 M159 32 L164 25 L169 32" stroke={visual === 'cmj_submax' ? emerald : accent} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <SvgText x="176" y="54" fill={visual === 'cmj_submax' ? emerald : accent} fontSize="10" fontWeight="800">
              {visual === 'cmj_submax' ? '~75%' : visual === 'rebound' ? 'REBOTE' : '100%'}
            </SvgText>
          </G>
        );
    }
  };

  return (
    <View style={[styles.schematicBox, { height }]}>
      <Svg width="100%" height="100%" viewBox="0 0 280 112" preserveAspectRatio="xMidYMid meet">
        {/* Grade sutil de laboratório */}
        <Line x1="0" y1="28" x2="280" y2="28" stroke="rgba(255,255,255,0.035)" strokeWidth="1" />
        <Line x1="0" y1="56" x2="280" y2="56" stroke="rgba(255,255,255,0.035)" strokeWidth="1" />
        <Line x1="0" y1="84" x2="280" y2="84" stroke="rgba(255,255,255,0.035)" strokeWidth="1" />
        {renderFigure()}
      </Svg>
    </View>
  );
};

export const ExerciseMediaPreview: React.FC<{
  demoVideoUrl?: string | null;
  visual: ExerciseVisualKey;
  focusTag: string;
  compact?: boolean;
  language: SupportedLanguage;
}> = ({ demoVideoUrl, visual, focusTag, compact = false, language }) => {
  const isPt = language === 'pt';
  const [videoFailed, setVideoFailed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [slowMo, setSlowMo] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    setVideoFailed(false);
    setSlowMo(false);
  }, [demoVideoUrl]);

  const showRealVideo = Boolean(
    Platform.OS === 'web' && demoVideoUrl && demoVideoUrl.trim().length > 0 && !videoFailed
  );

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

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const toggleSlowMo = () => {
    const v = videoRef.current;
    if (!v) return;
    const next = !slowMo;
    v.playbackRate = next ? 0.5 : 1.0;
    setSlowMo(next);
  };

  return (
    <View style={styles.mediaShell}>
      <View style={styles.mediaTopBar}>
        <View style={styles.focusTagPill}>
          <View style={styles.focusDot} />
          <Text style={styles.focusTagText}>{focusTag}</Text>
        </View>
        <Text style={styles.mediaStatusLabel}>
          {showRealVideo
            ? isPt
              ? 'VÍDEO DEMO'
              : 'DEMO VIDEO'
            : isPt
            ? 'GUIA BIOMECÂNICO'
            : 'BIOMECHANICAL GUIDE'}
        </Text>
      </View>

      {showRealVideo ? (
        <View style={[styles.videoFrame, compact && { maxHeight: 190 }]}>
          <video
            ref={videoRef}
            src={demoVideoUrl!}
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
            onError={() => setVideoFailed(true)}
            style={{
              width: '100%',
              height: compact ? '168px' : '210px',
              objectFit: 'cover',
              display: 'block',
              backgroundColor: '#07070A',
            }}
          />
          <View style={styles.videoControlsRow}>
            <TouchableOpacity style={styles.videoCtrlBtn} onPress={togglePlay} activeOpacity={0.8}>
              {isPlaying ? (
                <Pause size={13} color="#FAFAFA" />
              ) : (
                <Play size={13} color="#FAFAFA" />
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
              <Gauge size={13} color={slowMo ? '#FFFFFF' : '#A1A1AA'} />
              <Text style={[styles.videoCtrlText, slowMo && { color: '#FFFFFF' }]}>
                {slowMo ? '0.5×' : '1.0×'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.videoCtrlBtn} onPress={toggleMute} activeOpacity={0.8}>
              {isMuted ? (
                <VolumeX size={13} color="#A1A1AA" />
              ) : (
                <Volume2 size={13} color="#FAFAFA" />
              )}
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <BiomechanicalSchematic visual={visual} compact={compact} />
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
          demoVideoUrl={demoVideoUrl}
          visual={guide.visual}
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
    backgroundColor: '#07070A',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
  },
  mediaTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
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
  },
  schematicBox: {
    width: '100%',
    backgroundColor: '#09090D',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  videoFrame: {
    width: '100%',
    backgroundColor: '#07070A',
  },
  videoControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#0A0A0E',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  videoCtrlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#14141A',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
  },
  videoCtrlBtnActive: {
    backgroundColor: '#B91C1C',
    borderColor: '#DC2626',
  },
  videoCtrlText: {
    fontSize: 11,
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
    maxWidth: 420,
    maxHeight: '88%',
    backgroundColor: '#111116',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    gap: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  modalEyebrow: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#DC2626',
    letterSpacing: 1,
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
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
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
