import React from 'react';
import { View, StyleSheet, SafeAreaView } from 'react-native';
import { Colors } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { WorkoutHomeScreen } from './WorkoutHomeScreen';
import { EvaluationScreen } from './EvaluationScreen';
import { ProfileScreen } from './ProfileScreen';
import { OnboardingTutorialScreen } from './OnboardingTutorialScreen';
import { BottomNavBar } from '../components/BottomNavBar';

export const DashboardScreen: React.FC = () => {
  const { dashboardTab, userProfile, jumpHistory, officialEvaluations } = useApp();

  const isCalibrated = Boolean(
    userProfile.hasCompletedInitialEvaluation ||
      jumpHistory.length > 0 ||
      officialEvaluations.length > 0
  );

  // Enquanto não concluir a 1ª avaliação, abre direto no Passo 1 de 4 (Peso/Altura → Dias → Tutorial → Câmera)
  if (!isCalibrated) {
    return <OnboardingTutorialScreen />;
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.tabContent}>
        {dashboardTab === 'workouts' && <WorkoutHomeScreen />}
        {dashboardTab === 'evaluations' && <EvaluationScreen />}
        {dashboardTab === 'profile' && <ProfileScreen />}
      </View>
      <BottomNavBar />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  tabContent: {
    flex: 1,
  },
});
