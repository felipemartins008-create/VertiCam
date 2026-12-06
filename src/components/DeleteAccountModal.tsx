import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, Pressable, ActivityIndicator } from 'react-native';
import { Trash2, X } from 'lucide-react-native';
import { Colors, Fonts } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { AuthService } from '../services/supabase';
import { getSubscriptionCopy } from '../locales/subscriptionTranslations';
import { showAlert } from '../utils/showAlert';

interface Props {
  /** Estilo do gatilho: botão (Perfil) ou link discreto (tela de assinatura inativa) */
  variant?: 'button' | 'link';
}

/** Botão "Excluir conta" + confirmação. Apaga conta e dados (GDPR / LGPD). */
export const DeleteAccountButton: React.FC<Props> = ({ variant = 'button' }) => {
  const { language, logout } = useApp();
  const copy = getSubscriptionCopy(language);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    const r = await AuthService.deleteAccount();
    setBusy(false);
    if (!r.success) {
      showAlert(copy.deleteAccount, copy.genericError);
      return;
    }
    setOpen(false);
    showAlert(copy.deleteDoneTitle, copy.deleteDoneBody);
    await logout();
  };

  return (
    <>
      {variant === 'button' ? (
        <TouchableOpacity style={styles.trigger} onPress={() => setOpen(true)} activeOpacity={0.85}>
          <Trash2 size={15} color="#F87171" />
          <Text style={styles.triggerText}>{copy.deleteAccount}</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity style={styles.link} onPress={() => setOpen(true)}>
          <Trash2 size={14} color={Colors.textMuted} />
          <Text style={styles.linkText}>{copy.deleteAccount}</Text>
        </TouchableOpacity>
      )}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => !busy && setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => !busy && setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <View style={styles.header}>
              <Text style={styles.title}>{copy.deleteTitle}</Text>
              <TouchableOpacity onPress={() => !busy && setOpen(false)} hitSlop={10}>
                <X size={18} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>
            <Text style={styles.body}>{copy.deleteBody}</Text>
            <TouchableOpacity style={[styles.danger, busy && { opacity: 0.6 }]} onPress={confirm} disabled={busy} activeOpacity={0.85}>
              {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Trash2 size={15} color="#FFFFFF" />}
              <Text style={styles.dangerText}>{copy.deleteConfirm}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancel} onPress={() => setOpen(false)} disabled={busy} activeOpacity={0.85}>
              <Text style={styles.cancelText}>{copy.deleteCancel}</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
    backgroundColor: 'rgba(248, 113, 113, 0.06)',
  },
  triggerText: { color: '#F87171', fontSize: 13, fontWeight: '600' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  linkText: { color: Colors.textMuted, fontSize: 13 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.78)', justifyContent: 'center', padding: 20 },
  sheet: {
    backgroundColor: '#18181B',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 20,
    gap: 12,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: Fonts.display, fontSize: 17, fontWeight: '700', color: '#FFFFFF', flex: 1 },
  body: { color: '#A1A1AA', fontSize: 13, lineHeight: 19 },
  danger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#DC2626',
    height: 46,
    borderRadius: 11,
    marginTop: 4,
  },
  dangerText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  cancel: { height: 42, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: '#A1A1AA', fontSize: 13, fontWeight: '600' },
});
