import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  Linking,
  Platform,
} from 'react-native';
import { ShieldCheck, FileText, RotateCcw, X, ArrowLeft, Mail } from 'lucide-react-native';
import { Colors, Fonts } from '../theme/colors';
import { useApp } from '../context/AppContext';
import {
  getLegalCopy,
  LegalDocTab,
  SUPPORT_EMAIL,
} from '../locales/legalTranslations';

interface LegalDocumentViewProps {
  initialTab?: LegalDocTab;
  onClose: () => void;
  standalone?: boolean;
}

export const LegalDocumentView: React.FC<LegalDocumentViewProps> = ({
  initialTab = 'privacy',
  onClose,
  standalone = false,
}) => {
  const { language } = useApp();
  const copy = getLegalCopy(language);
  const [activeTab, setActiveTab] = useState<LegalDocTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const doc = copy.docs[activeTab];

  const handleSelectTab = (tab: LegalDocTab) => {
    setActiveTab(tab);
    if (standalone && Platform.OS === 'web' && typeof window !== 'undefined') {
      const targetPath = tab === 'privacy' ? '/privacy' : tab === 'terms' ? '/terms' : '/refund';
      const search = window.location.search || '';
      window.history.replaceState(window.history.state, '', `${targetPath}${search}`);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.innerContainer}>
        {/* Top Bar */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={onClose}
            activeOpacity={0.8}
          >
            {standalone ? (
              <ArrowLeft size={16} color="#FFFFFF" />
            ) : (
              <X size={16} color="#FFFFFF" />
            )}
            <Text style={styles.backBtnText}>{copy.backToApp}</Text>
          </TouchableOpacity>

          <Text style={styles.brandMark}>
            VERTI<Text style={styles.brandAccent}>CAM</Text>
          </Text>
        </View>

        {/* Tabs */}
        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'privacy' && styles.tabBtnActive]}
            onPress={() => handleSelectTab('privacy')}
            activeOpacity={0.8}
          >
            <ShieldCheck
              size={14}
              color={activeTab === 'privacy' ? '#FFFFFF' : '#A1A1AA'}
            />
            <Text
              style={[
                styles.tabText,
                activeTab === 'privacy' && styles.tabTextActive,
              ]}
            >
              {copy.tabs.privacy}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'terms' && styles.tabBtnActive]}
            onPress={() => handleSelectTab('terms')}
            activeOpacity={0.8}
          >
            <FileText
              size={14}
              color={activeTab === 'terms' ? '#FFFFFF' : '#A1A1AA'}
            />
            <Text
              style={[
                styles.tabText,
                activeTab === 'terms' && styles.tabTextActive,
              ]}
            >
              {copy.tabs.terms}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'refund' && styles.tabBtnActive]}
            onPress={() => handleSelectTab('refund')}
            activeOpacity={0.8}
          >
            <RotateCcw
              size={14}
              color={activeTab === 'refund' ? '#FFFFFF' : '#A1A1AA'}
            />
            <Text
              style={[
                styles.tabText,
                activeTab === 'refund' && styles.tabTextActive,
              ]}
            >
              {copy.tabs.refund}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Document Content */}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.updatedBadge}>{copy.lastUpdated}</Text>
          <Text style={styles.heading}>{doc.heading}</Text>
          <Text style={styles.intro}>{doc.intro}</Text>

          {doc.sections.map((section, index) => (
            <View key={index} style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              <Text style={styles.sectionBody}>{section.body}</Text>
            </View>
          ))}

          {/* Contact Box */}
          <View style={styles.contactCard}>
            <View style={styles.contactHeader}>
              <Mail size={16} color={Colors.primary} />
              <Text style={styles.contactLabel}>{copy.contactLabel}</Text>
            </View>
            <TouchableOpacity
              onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}
              activeOpacity={0.8}
            >
              <Text style={styles.contactEmail}>{SUPPORT_EMAIL}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
};

interface LegalDocumentModalProps {
  visible: boolean;
  initialTab?: LegalDocTab;
  onClose: () => void;
}

export const LegalDocumentModal: React.FC<LegalDocumentModalProps> = ({
  visible,
  initialTab = 'privacy',
  onClose,
}) => {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <LegalDocumentView initialTab={initialTab} onClose={onClose} />
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0A0A0B',
  },
  innerContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.07)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  backBtnText: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  brandMark: {
    fontFamily: Fonts.display,
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 1.2,
  },
  brandAccent: {
    color: Colors.primary,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
    marginBottom: 12,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: '#141417',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  tabBtnActive: {
    backgroundColor: 'rgba(230, 30, 42, 0.16)',
    borderColor: Colors.primary,
  },
  tabText: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: '#A1A1AA',
    fontWeight: '600',
  },
  tabTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 8,
    paddingBottom: 44,
    gap: 14,
  },
  updatedBadge: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: '#A1A1AA',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  heading: {
    fontFamily: Fonts.display,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  intro: {
    fontFamily: Fonts.body,
    fontSize: 14,
    lineHeight: 22,
    color: '#D4D4D8',
    marginBottom: 4,
  },
  sectionCard: {
    backgroundColor: '#141417',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    gap: 8,
  },
  sectionTitle: {
    fontFamily: Fonts.display,
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  sectionBody: {
    fontFamily: Fonts.body,
    fontSize: 13.5,
    lineHeight: 21,
    color: '#A1A1AA',
  },
  contactCard: {
    backgroundColor: 'rgba(230, 30, 42, 0.08)',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.25)',
    gap: 6,
    marginTop: 6,
  },
  contactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  contactLabel: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: '#E4E4E7',
    fontWeight: '600',
    flex: 1,
  },
  contactEmail: {
    fontFamily: Fonts.mono,
    fontSize: 14,
    color: Colors.primary,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
