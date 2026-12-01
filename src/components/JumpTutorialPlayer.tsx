import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
} from 'react-native';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Camera,
  ArrowRight,
  UploadCloud,
} from 'lucide-react-native';
import { Colors, Fonts } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { getFlowsCopy } from '../services/i18n';

interface JumpTutorialPlayerProps {
  initialTab?: 'setup' | 'cmj' | 'sj';
  onReadyToRecord?: () => void;
  hideHeader?: boolean;
}

export const JumpTutorialPlayer: React.FC<JumpTutorialPlayerProps> = ({
  onReadyToRecord,
}) => {
  const { language } = useApp();
  const copy = getFlowsCopy(language).onboarding;

  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [hasError, setHasError] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = true;
      videoRef.current.play().catch(() => {
        setIsPlaying(false);
      });
    }
  }, []);

  const togglePlay = () => {
    if (videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play();
        setIsPlaying(true);
      } else {
        videoRef.current.pause();
        setIsPlaying(false);
      }
    }
  };

  const toggleMute = () => {
    if (videoRef.current) {
      videoRef.current.muted = !isMuted;
      setIsMuted(!isMuted);
    }
  };

  const restartVideo = () => {
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play();
      setIsPlaying(true);
    }
  };

  return (
    <View style={styles.container}>
      {/* ── PLAYER DE VÍDEO NO FORMATO DO VÍDEO (SEM BORDAS PRETAS) ── */}
      <View style={styles.videoWrapper}>
        {Platform.OS === 'web' ? (
          <div
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: '360px',
              margin: '0 auto',
              borderRadius: '20px',
              overflow: 'hidden',
              boxShadow: '0 12px 36px rgba(0, 0, 0, 0.7), 0 0 20px rgba(230, 30, 42, 0.16)',
              border: '1px solid rgba(230, 30, 42, 0.32)',
            }}
          >
            {hasError ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '30px',
                  textAlign: 'center',
                  backgroundColor: '#18181B',
                }}
              >
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '24px',
                    backgroundColor: 'rgba(230, 30, 42, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Play size={24} color="#E61E2A" />
                </div>
                <div style={{ color: '#FFFFFF', fontSize: '14px', fontWeight: 'bold' }}>
                  {copy.videoReady}
                </div>
                <button
                  onClick={() => {
                    setHasError(false);
                    if (videoRef.current) {
                      videoRef.current.load();
                      videoRef.current.play();
                    }
                  }}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    backgroundColor: '#E61E2A',
                    color: '#FFFFFF',
                    border: 'none',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                  }}
                >
                  {copy.play}
                </button>
              </div>
            ) : (
              <video
                ref={videoRef}
                playsInline
                autoPlay
                loop
                muted={isMuted}
                controls
                preload="auto"
                onError={() => setHasError(true)}
                style={{
                  width: '100%',
                  height: 'auto',
                  aspectRatio: '9 / 16',
                  maxHeight: '480px',
                  borderRadius: '20px',
                  objectFit: 'cover',
                  display: 'block',
                  backgroundColor: 'transparent',
                }}
              >
                <source src="/assets/tutorial-video.mp4" type="video/mp4" />
                <source src="/tutorial-video.mp4" type="video/mp4" />
                <source src="/assets/assets/tutorial-video.mp4" type="video/mp4" />
                Seu navegador não suporta reprodução de vídeo.
              </video>
            )}

            {/* Overlay Play Central quando pausado */}
            {!isPlaying && (
              <div
                onClick={togglePlay}
                style={{
                  position: 'absolute',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  width: '64px',
                  height: '64px',
                  borderRadius: '32px',
                  backgroundColor: 'rgba(230, 30, 42, 0.92)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  boxShadow: '0 0 25px rgba(230, 30, 42, 0.6)',
                  zIndex: 10,
                }}
              >
                <svg width="28" height="28" viewBox="0 0 24 24" fill="#FFFFFF">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </div>
            )}
          </div>
        ) : (
          <View style={styles.mobilePlaceholder}>
            <Camera size={36} color={Colors.primary} />
            <Text style={styles.mobilePlaceholderText}>{copy.videoReady}</Text>
          </View>
        )}

        {/* ── BARRA COMPACTA DE CONTROLES ── */}
        <View style={styles.controlsRow}>
          <TouchableOpacity
            style={styles.controlBtn}
            onPress={togglePlay}
            activeOpacity={0.8}
          >
            {isPlaying ? (
              <Pause size={15} color="#FFFFFF" />
            ) : (
              <Play size={15} color="#FFFFFF" />
            )}
            <Text style={styles.controlBtnText}>
              {isPlaying ? copy.pause : copy.play}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.controlBtn}
            onPress={toggleMute}
            activeOpacity={0.8}
          >
            {isMuted ? (
              <VolumeX size={15} color="#A1A1AA" />
            ) : (
              <Volume2 size={15} color={Colors.primary} />
            )}
            <Text
              style={[
                styles.controlBtnText,
                !isMuted && { color: Colors.primary },
              ]}
            >
              {isMuted ? copy.enableAudio : copy.audioOn}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.controlBtnIconOnly}
            onPress={restartVideo}
            activeOpacity={0.8}
          >
            <RotateCcw size={15} color="#CBD5E1" />
          </TouchableOpacity>
        </View>
      </View>

      {/* ── APENAS O BOTÃO PARA A PESSOA ENCAMINHAR O VÍDEO ── */}
      {onReadyToRecord && (
        <TouchableOpacity
          style={styles.readyBtn}
          onPress={onReadyToRecord}
          activeOpacity={0.88}
        >
          <Text style={styles.readyBtnText}>{copy.sendVideoBtn}</Text>
          <ArrowRight size={20} color="#FFFFFF" strokeWidth={3} />
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
    gap: 16,
  },
  videoWrapper: {
    width: '100%',
    alignItems: 'center',
    gap: 10,
  },
  mobilePlaceholder: {
    height: 380,
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#18181B',
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  mobilePlaceholderText: {
    color: '#A1A1AA',
    fontSize: 14,
    fontWeight: '700',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    width: '100%',
    maxWidth: 360,
  },
  controlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  controlBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  controlBtnIconOnly: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  readyBtn: {
    width: '100%',
    maxWidth: 380,
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: Colors.primary,
    borderRadius: 16,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 18,
    elevation: 8,
    marginTop: 4,
    marginBottom: 16,
  },
  readyBtnText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
});
