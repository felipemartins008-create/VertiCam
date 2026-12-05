import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { getPasswordCopy } from '../locales/passwordTranslations';
import { supabase, isSupabaseConfigured } from '../services/supabaseClient';

/**
 * Quando o atleta abre o link "redefinir senha" do e-mail, o Supabase dispara o evento
 * PASSWORD_RECOVERY. Esta janela pede a nova senha e grava com auth.updateUser.
 */
export const PasswordRecoveryModal: React.FC = () => {
  const { language } = useApp();
  const copy = getPasswordCopy(language);
  const [visible, setVisible] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured || typeof supabase.auth.onAuthStateChange !== 'function') return;
    const { data } = supabase.auth.onAuthStateChange((event: string) => {
      if (event === 'PASSWORD_RECOVERY') setVisible(true);
    });
    return () => data?.subscription?.unsubscribe?.();
  }, []);

  const save = async () => {
    setError(null);
    if (password.length < 6) return setError(copy.tooShort);
    if (password !== confirm) return setError(copy.mismatch);
    setSaving(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (err) return setError(err.message);
    setDone(true);
    setTimeout(() => setVisible(false), 1500);
  };

  if (!visible) return null;
  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => setVisible(false)}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{copy.newPassTitle}</Text>
          <Text style={styles.subtitle}>{copy.newPassSubtitle}</Text>
          {done ? (
            <Text style={styles.success}>{copy.updated}</Text>
          ) : (
            <>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder={copy.newPassPlaceholder}
                placeholderTextColor="#52525B"
                secureTextEntry
                autoCapitalize="none"
              />
              <TextInput
                style={styles.input}
                value={confirm}
                onChangeText={setConfirm}
                placeholder={copy.confirmPlaceholder}
                placeholderTextColor="#52525B"
                secureTextEntry
                autoCapitalize="none"
              />
              {error && <Text style={styles.error}>{error}</Text>}
              <TouchableOpacity style={styles.btn} onPress={save} disabled={saving} activeOpacity={0.88}>
                {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.btnText}>{copy.save}</Text>}
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 420, backgroundColor: '#18181B', borderRadius: 18, borderWidth: 1, borderColor: '#3F3F46', padding: 20, gap: 12 },
  title: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  subtitle: { color: '#A1A1AA', fontSize: 14 },
  input: { backgroundColor: '#09090B', borderWidth: 1, borderColor: '#3F3F46', borderRadius: 12, color: '#FFFFFF', paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  error: { color: '#F87171', fontSize: 13 },
  success: { color: '#34D399', fontSize: 15, fontWeight: '700' },
  btn: { backgroundColor: '#E11D48', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
