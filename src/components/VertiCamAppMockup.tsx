import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Circle, Line, Defs, LinearGradient, Stop } from 'react-native-svg';
import {
  Camera,
  Zap,
  ShieldCheck,
  TrendingUp,
  Activity,
  CheckCircle2,
  Dumbbell,
} from 'lucide-react-native';
import { Colors, Fonts } from '../theme/colors';
import { SupportedLanguage } from '../locales/appTranslations';
import { getMockupCopy } from '../locales/mockupTranslations';

export type VertiCamMockupVariant =
  | 'camera'
  | 'readiness'
  | 'workout'
  | 'evaluation'
  | 'recovery';

interface VertiCamAppMockupProps {
  variant: VertiCamMockupVariant;
  language: SupportedLanguage;
  width: number;
  height: number;
  isHighlight?: boolean;
}

export const VertiCamAppMockup: React.FC<VertiCamAppMockupProps> = ({
  variant,
  language,
  width,
  height,
  isHighlight = false,
}) => {
  const copy = getMockupCopy(language);
  const scale = width / 172;
  const fs = (px: number) => Math.max(7, Math.round(px * scale * 10) / 10);

  return (
    <View
      style={[
        styles.bezel,
        {
          width,
          height,
          borderRadius: Math.round(24 * scale),
          padding: Math.max(5, Math.round(6 * scale)),
          borderColor: isHighlight
            ? 'rgba(230, 30, 42, 0.72)'
            : 'rgba(255, 255, 255, 0.22)',
        },
      ]}
    >
      <View
        style={[
          styles.screen,
          {
            borderRadius: Math.round(19 * scale),
            paddingHorizontal: Math.round(10 * scale),
            paddingTop: Math.round(7 * scale),
            paddingBottom: Math.round(7 * scale),
          },
        ]}
      >
        {/* Top Status Bar + Dynamic Island */}
        <View style={styles.statusRow}>
          <Text style={[styles.statusTime, { fontSize: fs(7.5) }]}>9:41</Text>
          <View
            style={[
              styles.dynamicIsland,
              {
                width: Math.round(44 * scale),
                height: Math.round(11 * scale),
                borderRadius: Math.round(6 * scale),
              },
            ]}
          />
          <View style={styles.signalDots}>
            <View style={[styles.signalDot, { width: Math.round(4 * scale), height: Math.round(4 * scale) }]} />
            <View style={[styles.signalDot, { width: Math.round(6 * scale), height: Math.round(4 * scale) }]} />
          </View>
        </View>

        {/* Mini Brand Bar */}
        <View style={styles.brandRow}>
          <Text style={[styles.brandText, { fontSize: fs(8.5) }]}>
            VERTI<Text style={{ color: Colors.primary }}>CAM</Text>
          </Text>
          <View style={styles.proPill}>
            <Text style={[styles.proPillText, { fontSize: fs(6.5) }]}>PRO</Text>
          </View>
        </View>

        {/* Screen Body */}
        <View style={styles.body}>
          {variant === 'camera' && (
            <View style={styles.screenStack}>
              <View style={styles.eyebrowPillRed}>
                <Camera size={Math.round(9 * scale)} color={Colors.primary} />
                <Text style={[styles.eyebrowPillTextRed, { fontSize: fs(6.8) }]} numberOfLines={1}>
                  {copy.camera.badge}
                </Text>
              </View>

              {/* Viewfinder */}
              <View style={styles.viewfinder}>
                <Svg width="100%" height="100%" viewBox="0 0 120 112">
                  {/* Corner Brackets */}
                  <Path d="M8 20 L8 8 L20 8" stroke="#10B981" strokeWidth="2" fill="none" />
                  <Path d="M100 8 L112 8 L112 20" stroke="#10B981" strokeWidth="2" fill="none" />
                  <Path d="M8 92 L8 104 L20 104" stroke="#10B981" strokeWidth="2" fill="none" />
                  <Path d="M100 104 L112 104 L112 92" stroke="#10B981" strokeWidth="2" fill="none" />
                  {/* Takeoff floor reference line */}
                  <Line x1="14" y1="92" x2="106" y2="92" stroke="#10B981" strokeWidth="1.2" strokeDasharray="4 3" />
                  {/* Peak apex line */}
                  <Line x1="14" y1="30" x2="106" y2="30" stroke="#E61E2A" strokeWidth="1.2" strokeDasharray="3 3" />
                  {/* Vertical jump vector */}
                  <Line x1="60" y1="88" x2="60" y2="34" stroke="#E61E2A" strokeWidth="2.2" />
                  <Path d="M55 40 L60 32 L65 40" stroke="#E61E2A" strokeWidth="2.2" fill="none" />
                  {/* Minimal athletic figure */}
                  <Circle cx="60" cy="46" r="5" fill="#FFFFFF" />
                  <Line x1="60" y1="51" x2="60" y2="70" stroke="#FFFFFF" strokeWidth="2.4" />
                  <Line x1="60" y1="56" x2="50" y2="62" stroke="#FFFFFF" strokeWidth="2" />
                  <Line x1="60" y1="56" x2="70" y2="62" stroke="#FFFFFF" strokeWidth="2" />
                  <Line x1="60" y1="70" x2="54" y2="85" stroke="#FFFFFF" strokeWidth="2.2" />
                  <Line x1="60" y1="70" x2="66" y2="85" stroke="#FFFFFF" strokeWidth="2.2" />
                </Svg>
                <View style={styles.viewfinderTag}>
                  <Text style={[styles.viewfinderTagText, { fontSize: fs(6.5) }]}>
                    {copy.camera.takeoff} ✓
                  </Text>
                </View>
              </View>

              {/* Telemetry Metrics */}
              <View style={styles.metricsRow}>
                <View style={styles.metricMiniCard}>
                  <Text style={[styles.metricMiniLabel, { fontSize: fs(6.5) }]} numberOfLines={1}>
                    {copy.camera.flightLabel}
                  </Text>
                  <Text style={[styles.metricMiniValue, { fontSize: fs(10.5) }]}>0.618s</Text>
                </View>
                <View style={[styles.metricMiniCard, styles.metricMiniCardRed]}>
                  <Text style={[styles.metricMiniLabel, { fontSize: fs(6.5) }]} numberOfLines={1}>
                    {copy.camera.heightLabel}
                  </Text>
                  <Text style={[styles.metricMiniValue, { color: Colors.primary, fontSize: fs(10.5) }]}>
                    46.8 cm
                  </Text>
                </View>
              </View>

              <View style={styles.miniCta}>
                <Text style={[styles.miniCtaText, { fontSize: fs(7.5) }]} numberOfLines={1}>
                  {copy.camera.cta}
                </Text>
              </View>
            </View>
          )}

          {variant === 'readiness' && (
            <View style={styles.screenStack}>
              <View style={styles.eyebrowPillGreen}>
                <Zap size={Math.round(9 * scale)} color="#10B981" />
                <Text style={[styles.eyebrowPillTextGreen, { fontSize: fs(6.8) }]} numberOfLines={1}>
                  {copy.readiness.eyebrow}
                </Text>
              </View>

              {/* Readiness Big Gauge Card */}
              <View style={[styles.heroCard, { borderColor: 'rgba(16, 185, 129, 0.4)' }]}>
                <Text style={[styles.heroBigNumber, { color: '#10B981', fontSize: fs(26) }]}>97%</Text>
                <Text style={[styles.heroStatusTitle, { fontSize: fs(9) }]} numberOfLines={1}>
                  {copy.readiness.status}
                </Text>
                <View style={styles.greenZoneBadge}>
                  <Text style={[styles.greenZoneText, { fontSize: fs(6.3) }]} numberOfLines={1}>
                    {copy.readiness.zoneLabel}
                  </Text>
                </View>
              </View>

              {/* Today vs Base */}
              <View style={styles.metricsRow}>
                <View style={styles.metricMiniCard}>
                  <Text style={[styles.metricMiniLabel, { fontSize: fs(6.5) }]} numberOfLines={1}>
                    {copy.readiness.todayCmj}
                  </Text>
                  <Text style={[styles.metricMiniValue, { color: '#10B981', fontSize: fs(11) }]}>
                    46.8 cm
                  </Text>
                </View>
                <View style={styles.metricMiniCard}>
                  <Text style={[styles.metricMiniLabel, { fontSize: fs(6.5) }]} numberOfLines={1}>
                    {copy.readiness.baseline}
                  </Text>
                  <Text style={[styles.metricMiniValue, { fontSize: fs(11) }]}>45.2 cm</Text>
                </View>
              </View>

              <View style={styles.miniCta}>
                <Text style={[styles.miniCtaText, { fontSize: fs(7.5) }]} numberOfLines={1}>
                  {copy.readiness.cta}
                </Text>
              </View>
            </View>
          )}

          {variant === 'workout' && (
            <View style={styles.screenStack}>
              <View style={styles.eyebrowPillRed}>
                <Dumbbell size={Math.round(9 * scale)} color={Colors.primary} />
                <Text style={[styles.eyebrowPillTextRed, { fontSize: fs(6.8) }]} numberOfLines={1}>
                  {copy.workout.eyebrow}
                </Text>
              </View>

              <View style={styles.heroCard}>
                <Text style={[styles.exerciseTitle, { fontSize: fs(10) }]} numberOfLines={1}>
                  {copy.workout.exercise}
                </Text>
                <View style={styles.loadBadgeRow}>
                  <Text style={[styles.loadBigValue, { fontSize: fs(20) }]}>18 kg</Text>
                  <View style={styles.setsChip}>
                    <Text style={[styles.setsChipText, { fontSize: fs(7) }]}>
                      {copy.workout.setsLabel}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.metricMiniLabel, { fontSize: fs(6.5) }]}>
                  {copy.workout.loadLabel}
                </Text>
              </View>

              {/* Velocity Loss Bar */}
              <View style={styles.velocityCard}>
                <View style={styles.velocityHeader}>
                  <Text style={[styles.metricMiniLabel, { fontSize: fs(6.5) }]} numberOfLines={1}>
                    {copy.workout.velocityLabel}
                  </Text>
                  <Text style={[styles.velocityPct, { fontSize: fs(8) }]}>-4.2%</Text>
                </View>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: '78%' }]} />
                </View>
                <Text style={[styles.optimalTagText, { fontSize: fs(6.5) }]} numberOfLines={1}>
                  ⚡ {copy.workout.optimalTag}
                </Text>
              </View>

              <View style={styles.miniCta}>
                <Text style={[styles.miniCtaText, { fontSize: fs(7.5) }]} numberOfLines={1}>
                  {copy.workout.cta}
                </Text>
              </View>
            </View>
          )}

          {variant === 'evaluation' && (
            <View style={styles.screenStack}>
              <View style={styles.eyebrowPillRed}>
                <TrendingUp size={Math.round(9 * scale)} color={Colors.primary} />
                <Text style={[styles.eyebrowPillTextRed, { fontSize: fs(6.8) }]} numberOfLines={1}>
                  {copy.evaluation.eyebrow}
                </Text>
              </View>

              {/* Evolution Chart Card */}
              <View style={styles.chartCard}>
                <View style={styles.chartHeaderRow}>
                  <Text style={[styles.exerciseTitle, { fontSize: fs(8.5) }]} numberOfLines={1}>
                    {copy.evaluation.title}
                  </Text>
                  <View style={styles.prBadge}>
                    <Text style={[styles.prBadgeText, { fontSize: fs(6.5) }]}>
                      {copy.evaluation.gainTag}
                    </Text>
                  </View>
                </View>
                <Svg width="100%" height={Math.round(78 * scale)} viewBox="0 0 130 68">
                  <Defs>
                    <LinearGradient id="verticamGrad" x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0" stopColor="#E61E2A" stopOpacity="0.45" />
                      <Stop offset="1" stopColor="#E61E2A" stopOpacity="0.02" />
                    </LinearGradient>
                  </Defs>
                  <Path
                    d="M8 54 C36 48, 56 38, 86 24 C102 17, 112 13, 122 10 L122 64 L8 64 Z"
                    fill="url(#verticamGrad)"
                  />
                  <Path
                    d="M8 54 C36 48, 56 38, 86 24 C102 17, 112 13, 122 10"
                    stroke="#E61E2A"
                    strokeWidth="2.4"
                    fill="none"
                  />
                  <Circle cx="8" cy="54" r="3" fill="#A1A1AA" />
                  <Circle cx="48" cy="41" r="3" fill="#E61E2A" />
                  <Circle cx="86" cy="24" r="3" fill="#E61E2A" />
                  <Circle cx="122" cy="10" r="4" fill="#10B981" stroke="#FFFFFF" strokeWidth="1.5" />
                </Svg>
              </View>

              {/* CMJ / SJ / EUR Trio */}
              <View style={styles.metricsRow}>
                <View style={styles.metricMiniCard}>
                  <Text style={[styles.metricMiniLabel, { fontSize: fs(6.3) }]}>
                    {copy.evaluation.cmjLabel}
                  </Text>
                  <Text style={[styles.metricMiniValue, { color: Colors.primary, fontSize: fs(9.5) }]}>
                    46.8
                  </Text>
                </View>
                <View style={styles.metricMiniCard}>
                  <Text style={[styles.metricMiniLabel, { fontSize: fs(6.3) }]}>
                    {copy.evaluation.sjLabel}
                  </Text>
                  <Text style={[styles.metricMiniValue, { fontSize: fs(9.5) }]}>42.9</Text>
                </View>
                <View style={styles.metricMiniCard}>
                  <Text style={[styles.metricMiniLabel, { fontSize: fs(6.3) }]}>
                    {copy.evaluation.eurLabel}
                  </Text>
                  <Text style={[styles.metricMiniValue, { color: '#10B981', fontSize: fs(9.5) }]}>
                    1.09
                  </Text>
                </View>
              </View>
            </View>
          )}

          {variant === 'recovery' && (
            <View style={styles.screenStack}>
              <View style={styles.eyebrowPillGreen}>
                <ShieldCheck size={Math.round(9 * scale)} color="#10B981" />
                <Text style={[styles.eyebrowPillTextGreen, { fontSize: fs(6.8) }]} numberOfLines={1}>
                  {copy.recovery.eyebrow}
                </Text>
              </View>

              <View style={styles.heroCard}>
                <View style={styles.velocityHeader}>
                  <Text style={[styles.metricMiniLabel, { fontSize: fs(6.8) }]} numberOfLines={1}>
                    {copy.recovery.kneePainLabel}
                  </Text>
                  <Activity size={Math.round(10 * scale)} color="#10B981" />
                </View>
                <Text style={[styles.heroBigNumber, { color: '#10B981', fontSize: fs(15) }]} numberOfLines={1}>
                  {copy.recovery.lowRisk}
                </Text>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: '14%', backgroundColor: '#10B981' }]} />
                </View>
              </View>

              <View style={styles.velocityCard}>
                <Text style={[styles.exerciseTitle, { fontSize: fs(8.8) }]} numberOfLines={1}>
                  {copy.recovery.protocolTitle}
                </Text>
                <Text style={[styles.metricMiniLabel, { fontSize: fs(6.8) }]} numberOfLines={1}>
                  {copy.recovery.protocolDetail}
                </Text>
              </View>

              <View style={styles.readyShieldPill}>
                <CheckCircle2 size={Math.round(11 * scale)} color="#10B981" />
                <Text style={[styles.readyShieldText, { fontSize: fs(7) }]} numberOfLines={1}>
                  {copy.recovery.readyBadge}
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* Home Indicator */}
        <View
          style={[
            styles.homeIndicator,
            {
              width: Math.round(48 * scale),
              height: Math.max(2.5, Math.round(3 * scale)),
            },
          ]}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bezel: {
    backgroundColor: '#1C1C20',
    borderWidth: 1.5,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.6,
    shadowRadius: 20,
    elevation: 10,
  },
  screen: {
    flex: 1,
    backgroundColor: '#0A0A0B',
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  statusTime: {
    fontFamily: Fonts.mono,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  dynamicIsland: {
    backgroundColor: '#000000',
    borderWidth: 0.6,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  signalDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  signalDot: {
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
    opacity: 0.85,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 5,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.07)',
    marginBottom: 6,
  },
  brandText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  proPill: {
    backgroundColor: 'rgba(230, 30, 42, 0.18)',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  proPillText: {
    fontFamily: Fonts.mono,
    color: Colors.primary,
    fontWeight: '800',
  },
  body: {
    flex: 1,
    justifyContent: 'center',
  },
  screenStack: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 6,
  },
  eyebrowPillRed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(230, 30, 42, 0.12)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  eyebrowPillTextRed: {
    fontFamily: Fonts.mono,
    color: Colors.primary,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  eyebrowPillGreen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  eyebrowPillTextGreen: {
    fontFamily: Fonts.mono,
    color: '#10B981',
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  viewfinder: {
    flex: 1,
    minHeight: 84,
    backgroundColor: '#131317',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
    position: 'relative',
  },
  viewfinderTag: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  viewfinderTagText: {
    fontFamily: Fonts.mono,
    color: '#10B981',
    fontWeight: '800',
  },
  heroCard: {
    backgroundColor: '#18181B',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 8,
    alignItems: 'center',
    gap: 3,
  },
  heroBigNumber: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  heroStatusTitle: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  greenZoneBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 2,
  },
  greenZoneText: {
    fontFamily: Fonts.mono,
    color: '#10B981',
    fontWeight: '800',
  },
  exerciseTitle: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontWeight: '800',
    alignSelf: 'flex-start',
  },
  loadBadgeRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  loadBigValue: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontWeight: '900',
  },
  setsChip: {
    backgroundColor: 'rgba(230, 30, 42, 0.18)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  setsChipText: {
    fontFamily: Fonts.mono,
    color: Colors.primary,
    fontWeight: '800',
  },
  velocityCard: {
    backgroundColor: '#18181B',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 8,
    gap: 5,
  },
  velocityHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  velocityPct: {
    fontFamily: Fonts.mono,
    color: '#10B981',
    fontWeight: '800',
  },
  barTrack: {
    width: '100%',
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  optimalTagText: {
    fontFamily: Fonts.mono,
    color: '#D4D4D8',
    fontWeight: '700',
  },
  chartCard: {
    flex: 1,
    backgroundColor: '#18181B',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 8,
    justifyContent: 'space-between',
  },
  chartHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  prBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  prBadgeText: {
    fontFamily: Fonts.mono,
    color: '#10B981',
    fontWeight: '800',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 5,
  },
  metricMiniCard: {
    flex: 1,
    backgroundColor: '#18181B',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingVertical: 5,
    paddingHorizontal: 5,
    alignItems: 'center',
    gap: 2,
  },
  metricMiniCardRed: {
    borderColor: 'rgba(230, 30, 42, 0.35)',
    backgroundColor: 'rgba(230, 30, 42, 0.08)',
  },
  metricMiniLabel: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontWeight: '700',
  },
  metricMiniValue: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontWeight: '800',
  },
  miniCta: {
    backgroundColor: Colors.primary,
    borderRadius: 8,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniCtaText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  readyShieldPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 6,
  },
  readyShieldText: {
    fontFamily: Fonts.mono,
    color: '#10B981',
    fontWeight: '800',
  },
  homeIndicator: {
    backgroundColor: 'rgba(255,255,255,0.35)',
    borderRadius: 99,
    alignSelf: 'center',
    marginTop: 5,
  },
});
