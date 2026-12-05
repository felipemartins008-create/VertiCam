import React, { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { RealJumpCamera } from '../components/RealJumpCamera';
import type { JumpHeightMethod } from '../utils/jumpVideoAnalyzer';

/**
 * Laboratório de calibragem (uso interno). Roda o avaliador completo — detecção automática,
 * correção manual e cálculo — SEM salvar nada. Só abre fora do site oficial (preview/localhost).
 */
export const JumpLabScreen: React.FC = () => {
  const [jumpType, setJumpType] = useState<'CMJ' | 'SJ'>('CMJ');
  const [runKey, setRunKey] = useState(0);
  const [result, setResult] = useState<{ heights: number[]; methods: JumpHeightMethod[] } | null>(null);

  const reset = (type: 'CMJ' | 'SJ') => {
    setJumpType(type);
    setResult(null);
    setRunKey((k) => k + 1);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#0A0A0B' }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={{ color: '#FBBF24', fontSize: 20, fontWeight: '900' }}>Laboratório de salto</Text>
      <Text style={{ color: '#A1A1AA', fontSize: 13 }}>
        Teste do avaliador: nada é salvo. Cada salto mostra a altura NOVA (velocidade de decolagem, parábola do quadril)
        e a ANTIGA (tempo de voo). Ajuste decolagem/pouso manualmente para ver como cada método reage.
      </Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['CMJ', 'SJ'] as const).map((t) => (
          <TouchableOpacity
            key={t}
            onPress={() => reset(t)}
            style={{
              paddingVertical: 8,
              paddingHorizontal: 16,
              borderRadius: 10,
              backgroundColor: jumpType === t ? '#E11D48' : '#27272A',
            }}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>{t}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {result ? (
        <View style={{ backgroundColor: '#18181B', borderRadius: 12, padding: 14, gap: 6 }}>
          <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Resultado confirmado ({jumpType})</Text>
          {result.heights.map((h, i) => (
            <Text key={i} style={{ color: '#E5E7EB' }}>
              {`Salto ${i + 1}: ${h.toFixed(1)} cm · ${result.methods[i] === 'takeoff_velocity' ? 'parábola' : 'tempo de voo'}`}
            </Text>
          ))}
          <TouchableOpacity onPress={() => reset(jumpType)} style={{ marginTop: 8 }}>
            <Text style={{ color: '#FBBF24', fontWeight: '800' }}>Testar outro vídeo</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <RealJumpCamera
          key={runKey}
          jumpType={jumpType}
          attemptNumber={1}
          totalAttempts={3}
          variant="evaluation"
          showDiagnostics
          onJumpConfirmed={(h, m) => setResult({ heights: [h], methods: [m || 'flight_time'] })}
          onBatchJumpsConfirmed={(hs, ms) => setResult({ heights: hs, methods: ms || hs.map(() => 'flight_time') })}
        />
      )}
    </ScrollView>
  );
};
