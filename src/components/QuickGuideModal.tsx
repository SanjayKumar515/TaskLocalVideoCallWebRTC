import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../theme/colors';

interface Props {
  visible: boolean;
  onClose: () => void;
}

const STEPS = [
  {
    num: '1',
    title: 'Share One Network',
    desc: 'Connect both Android phones to the same Wi-Fi router, or turn on Mobile Hotspot on Phone A and connect Phone B to it.',
  },
  {
    num: '2',
    title: 'Start Host Server (Phone A)',
    desc: 'Tap "Start a Video Call", allow permissions, and start the local server. Note the Room ID and Local IP.',
  },
  {
    num: '3',
    title: 'Join & Call (Phone B)',
    desc: 'Tap "Join a Call", select the auto-discovered Host (or enter IP & Port 8888), and tap Start Video Call.',
  },
];

export function QuickGuideModal({ visible, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Same-Network Quick Guide</Text>
          <Text style={styles.subtitle}>
            Direct peer-to-peer WebRTC without internet, Firebase, or STUN/TURN servers.
          </Text>

          <View style={styles.steps}>
            {STEPS.map(step => (
              <View key={step.num} style={styles.stepRow}>
                <View style={styles.numCircle}>
                  <Text style={styles.numText}>{step.num}</Text>
                </View>
                <View style={styles.stepTextWrap}>
                  <Text style={styles.stepTitle}>{step.title}</Text>
                  <Text style={styles.stepDesc}>{step.desc}</Text>
                </View>
              </View>
            ))}
          </View>

          <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.85}>
            <Text style={styles.closeText}>Got It</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(5, 8, 16, 0.86)',
    justifyContent: 'center',
    padding: 22,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  title: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  steps: {
    marginTop: 18,
    gap: 14,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  numCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.infoSoft,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  numText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  stepTextWrap: {
    flex: 1,
  },
  stepTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  stepDesc: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  closeBtn: {
    marginTop: 22,
    backgroundColor: colors.primary,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  closeText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
});
