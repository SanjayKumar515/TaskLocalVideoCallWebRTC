import React, { useEffect, useRef } from 'react';
import { Animated, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../theme/colors';
import type { IncomingCallEvent } from '../types/p2p';
import { PhoneIcon } from './Icons';

interface Props {
  visible: boolean;
  incomingCall: IncomingCallEvent | null;
  onAccept: () => void;
  onReject: () => void;
}

export function IncomingCallModal({ visible, incomingCall, onAccept, onReject }: Props) {
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!visible) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.18,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 650,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim, visible]);

  if (!visible || !incomingCall) {
    return null;
  }

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.ringWrapper}>
            <Animated.View style={[styles.outerPulse, { transform: [{ scale: pulseAnim }] }]} />
            <View style={styles.middleRing}>
              <View style={styles.avatarRing}>
                <Text style={styles.avatarText}>
                  {(incomingCall.callerName || 'C').slice(0, 1).toUpperCase()}
                </Text>
              </View>
            </View>
          </View>

          <Text style={styles.kicker}>INCOMING LOCAL VIDEO CALL</Text>
          <Text style={styles.caller}>{incomingCall.callerName}</Text>
          <View style={styles.metaPill}>
            <Text style={styles.meta}>
              {incomingCall.remoteIp || 'LAN Peer'} • Room {incomingCall.roomId}
            </Text>
          </View>

          <View style={styles.buttonRow}>
            <TouchableOpacity style={styles.actionCol} onPress={onReject} activeOpacity={0.8}>
              <View style={[styles.circleBtn, styles.rejectBtn]}>
                <View style={styles.rejectIconRotate}>
                  <PhoneIcon color={colors.white} />
                </View>
              </View>
              <Text style={styles.actionLabel}>Decline</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.actionCol} onPress={onAccept} activeOpacity={0.8}>
              <View style={[styles.circleBtn, styles.acceptBtn]}>
                <PhoneIcon color={colors.white} />
              </View>
              <Text style={styles.actionLabel}>Accept</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(5, 8, 16, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.surface,
    borderRadius: 28,
    padding: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  ringWrapper: {
    width: 132,
    height: 132,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  outerPulse: {
    position: 'absolute',
    width: 124,
    height: 124,
    borderRadius: 62,
    backgroundColor: 'rgba(37, 99, 235, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
  },
  middleRing: {
    width: 102,
    height: 102,
    borderRadius: 51,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarRing: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 2,
    borderColor: colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.text,
    fontSize: 34,
    fontWeight: '800',
  },
  kicker: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  caller: {
    color: colors.text,
    fontSize: 25,
    fontWeight: '800',
    marginTop: 8,
    textAlign: 'center',
  },
  metaPill: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  meta: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginTop: 34,
  },
  actionCol: {
    alignItems: 'center',
    gap: 8,
  },
  circleBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  rejectBtn: {
    backgroundColor: colors.dangerCardBg,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.45)',
  },
  acceptBtn: {
    backgroundColor: colors.clientCardBg,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.45)',
  },
  rejectIconRotate: {
    transform: [{ rotate: '135deg' }],
  },
  actionLabel: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
});
