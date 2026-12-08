import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AlertTriangle, Calendar, Check, X, Zap } from 'lucide-react-native';
import { Colors, Fonts } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { getFlowsCopy } from '../services/i18n';

const DAY_CYCLE = [1, 2, 3, 4, 5, 6, 0]; // Seg, Ter, Qua, Qui, Sex, Sáb, Dom

const getCycleIndex = (dayId: number) => DAY_CYCLE.indexOf(dayId);

const areDaysConsecutive = (dayA: number, dayB: number): boolean => {
  const idxA = getCycleIndex(dayA);
  const idxB = getCycleIndex(dayB);
  if (idxA === -1 || idxB === -1) return false;
  const diff = Math.abs(idxA - idxB);
  return diff === 1 || diff === 6;
};

interface WorkoutDaysModalProps {
  visible: boolean;
  onClose: () => void;
}

export const WorkoutDaysModal: React.FC<WorkoutDaysModalProps> = ({
  visible,
  onClose,
}) => {
  const { userProfile, updateProfile, language } = useApp();
  const copy = getFlowsCopy(language).onboarding;

  const [selectedDays, setSelectedDays] = useState<number[]>(
    userProfile.workoutDays || []
  );
  const [warning, setWarning] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    if (visible) {
      setSelectedDays(userProfile.workoutDays || []);
      setWarning(null);
    }
  }, [visible, userProfile.workoutDays]);

  const daysOfWeek = DAY_CYCLE.map((id, idx) => ({
    id,
    label: copy.dayShortLabels[idx] || '',
  }));

  const toggleDay = (dayId: number) => {
    if (selectedDays.includes(dayId)) {
      setSelectedDays(selectedDays.filter((d) => d !== dayId));
      setWarning(null);
      return;
    }

    const hasConsecutive = selectedDays.some((existing) =>
      areDaysConsecutive(dayId, existing)
    );
    if (hasConsecutive) {
      setWarning(copy.consecutiveWarning);
      return;
    }

    setWarning(null);
    setSelectedDays([...selectedDays, dayId]);
  };

  const applyPreset = (preset: number[]) => {
    setSelectedDays(preset);
    setWarning(null);
  };

  const handleSave = async () => {
    if (selectedDays.length === 0) {
      setWarning(copy.selectAtLeastOne);
      return;
    }
    setSaving(true);
    try {
      await updateProfile({ workoutDays: selectedDays });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const saveLabel =
    language === 'pt'
      ? 'SALVAR DIAS DE TREINO'
      : language === 'it'
      ? 'SALVA GIORNI DI ALLENAMENTO'
      : 'SAVE WORKOUT DAYS';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <View style={styles.iconCircle}>
                <Calendar size={18} color={Colors.primary} strokeWidth={2.5} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.eyebrow}>{copy.weeklyPlanEyebrow}</Text>
                <Text style={styles.title}>{copy.weeklyPlanTitle}</Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              activeOpacity={0.75}
            >
              <X size={16} color="#A1A1AA" />
            </TouchableOpacity>
          </View>

          <View style={styles.daysRow}>
            {daysOfWeek.map((day) => {
              const isSelected = selectedDays.includes(day.id);
              return (
                <TouchableOpacity
                  key={day.id}
                  style={[styles.dayBtn, isSelected && styles.dayBtnSelected]}
                  onPress={() => toggleDay(day.id)}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[
                      styles.dayBtnText,
                      isSelected && styles.dayBtnTextSelected,
                    ]}
                  >
                    {day.label}
                  </Text>
                  {isSelected && (
                    <View style={styles.dayCheckDot}>
                      <Check size={8} color="#000000" strokeWidth={3.5} />
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          {warning && (
            <View style={styles.warningBox}>
              <AlertTriangle size={16} color="#F59E0B" style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.warningTitle}>{copy.restRequiredTitle}</Text>
                <Text style={styles.warningText}>{warning}</Text>
              </View>
            </View>
          )}

          <View style={styles.presetsBox}>
            <Text style={styles.presetsLabel}>{copy.quickPresets}</Text>
            <View style={styles.presetsRow}>
              <TouchableOpacity
                style={[
                  styles.presetBtn,
                  selectedDays.length === 3 &&
                    selectedDays.includes(1) &&
                    selectedDays.includes(3) &&
                    selectedDays.includes(5) &&
                    styles.presetBtnActive,
                ]}
                onPress={() => applyPreset([1, 3, 5])}
                activeOpacity={0.8}
              >
                <Text style={styles.presetBtnText}>{copy.presetMonWedFri}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.presetBtn,
                  selectedDays.length === 3 &&
                    selectedDays.includes(2) &&
                    selectedDays.includes(4) &&
                    selectedDays.includes(6) &&
                    styles.presetBtnActive,
                ]}
                onPress={() => applyPreset([2, 4, 6])}
                activeOpacity={0.8}
              >
                <Text style={styles.presetBtnText}>{copy.presetTueThuSat}</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.summaryRow}>
            <Zap
              size={13}
              color={selectedDays.length > 0 ? '#10B981' : '#94A3B8'}
            />
            <Text style={styles.summaryText}>
              {selectedDays.length > 0 ? (
                <>
                  {copy.selectedPrefix}
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                    {`${selectedDays.length} ${
                      selectedDays.length === 1 ? copy.daySingular : copy.dayPlural
                    }${copy.perWeek ? ` ${copy.perWeek}` : ''}`}
                  </Text>
                </>
              ) : (
                copy.noDaysSelected
              )}
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.saveBtn,
              (selectedDays.length === 0 || saving) && { opacity: 0.5 },
            ]}
            onPress={handleSave}
            disabled={saving}
            activeOpacity={0.88}
          >
            <Text style={styles.saveBtnText}>{saveLabel}</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#111114',
    borderRadius: 20,
    padding: 18,
    gap: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontFamily: Fonts.mono,
    color: Colors.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  title: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#18181B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  dayBtn: {
    flex: 1,
    height: 52,
    borderRadius: 12,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  dayBtnSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  dayBtnText: {
    color: '#A1A1AA',
    fontSize: 11,
    fontWeight: '700',
  },
  dayBtnTextSelected: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  dayCheckDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  warningBox: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  warningTitle: {
    color: '#F59E0B',
    fontSize: 12,
    fontWeight: '800',
  },
  warningText: {
    color: '#FDE68A',
    fontSize: 11,
    lineHeight: 15,
    marginTop: 2,
  },
  presetsBox: {
    gap: 8,
  },
  presetsLabel: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '600',
  },
  presetsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
  },
  presetBtnActive: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
  },
  presetBtnText: {
    color: '#E4E4E7',
    fontSize: 11,
    fontWeight: '700',
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  summaryText: {
    color: '#A1A1AA',
    fontSize: 12,
  },
  saveBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
});
