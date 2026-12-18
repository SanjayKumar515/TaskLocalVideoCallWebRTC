import React, { useEffect, useRef } from 'react';
import { Animated, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../theme/colors';
import type { IncomingCallEvent, PermissionStatus } from '../types/p2p';
import { PhoneIcon } from './Icons';

interface Props {
  visible: boolean;
  incomingCall: IncomingCallEvent | null;
  permissions?: PermissionStatus;
  onAccept: () => void;
  onReject: () => void;
  onOpenSettings?: () => void;
}

export function IncomingCallModal({
  visible,
  incomingCall,
  permissions,
  onAccept,
  onReject,
  onOpenSettings,
}: Props) {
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

          {permissions && !permissions.allGranted ? (
            <View style={styles.permissionWarnBox}>
              <Text style={styles.permissionWarnText}>
                {permissions.neverAskAgain
                  ? 'Camera & Microphone permissions are permanently denied. Open Settings to allow them before accepting.'
                  : 'Camera & Microphone permissions are required to accept this video call.'}
              </Text>
              {permissions.neverAskAgain && onOpenSettings ? (
                <TouchableOpacity
                  style={styles.settingsPill}
                  onPress={onOpenSettings}
                  activeOpacity={0.8}>
                  <Text style={styles.settingsPillText}>Open Settings</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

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
  permissionWarnBox: {
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: colors.warningSoft,
    borderWidth: 1,
    borderColor: colors.warning,
    alignItems: 'center',
    gap: 8,
    width: '100%',
  },
  permissionWarnText: {
    color: colors.warning,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 17,
  },
  settingsPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.warning,
  },
  settingsPillText: {
    color: '#070C18',
    fontSize: 12,
    fontWeight: '800',
  },
});
