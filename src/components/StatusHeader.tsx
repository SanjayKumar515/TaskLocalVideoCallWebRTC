import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../theme/colors';
import type { AppMode, ConnectionStatus, NetworkInfo } from '../types/p2p';
import { BrandCameraIcon, DocumentIcon } from './Icons';

interface Props {
  mode: AppMode;
  networkInfo: NetworkInfo;
  connectionStatus: ConnectionStatus;
  logCount: number;
  onBack?: () => void;
  onOpenLogs: () => void;
}

export function StatusHeader({
  mode,
  networkInfo,
  connectionStatus,
  logCount,
  onBack,
  onOpenLogs,
}: Props) {
  const statusColor =
    connectionStatus === 'connected' || connectionStatus === 'listening'
      ? colors.success
      : connectionStatus === 'connecting' || connectionStatus === 'reconnecting'
      ? colors.warning
      : connectionStatus === 'failed'
      ? colors.danger
      : colors.textMuted;

  return (
    <View style={styles.container}>
      <View style={styles.leftRow}>
        {mode !== 'home' && onBack ? (
          <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.75}>
            <Text style={styles.backText}>{'<'}</Text>
          </TouchableOpacity>
        ) : (
          <BrandCameraIcon />
        )}

        {mode === 'home' ? (
          <Text style={styles.brandTitle}>
            LANMeet <Text style={styles.brandAccent}>P2P</Text>
          </Text>
        ) : (
          <View style={styles.titleWrap}>
            <Text style={styles.title}>{mode === 'host' ? 'Host Server' : 'Client Connect'}</Text>
            <View style={styles.netRow}>
              <View
                style={[
                  styles.netDot,
                  { backgroundColor: networkInfo.isConnected ? colors.success : colors.danger },
                ]}
              />
              <Text style={styles.subtitle} numberOfLines={1}>
                {networkInfo.isConnected
                  ? `${networkInfo.transportType} • ${networkInfo.localIp || 'LAN Ready'}`
                  : 'No Local Wi-Fi / Hotspot'}
              </Text>
            </View>
          </View>
        )}
      </View>

      <View style={styles.rightRow}>
        {mode !== 'home' ? (
          <View style={[styles.badge, { borderColor: statusColor }]}>
            <View style={[styles.dot, { backgroundColor: statusColor }]} />
            <Text style={[styles.badgeText, { color: statusColor }]}>
              {connectionStatus.toUpperCase()}
            </Text>
          </View>
        ) : null}

        <TouchableOpacity style={styles.logsPill} onPress={onOpenLogs} activeOpacity={0.75}>
          <DocumentIcon color={colors.textSecondary} />
          <Text style={styles.logsBtnText}>
            Logs{mode !== 'home' && logCount > 0 ? ` (${logCount})` : ''}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: 'transparent',
  },
  leftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  brandTitle: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  brandAccent: {
    color: colors.primary,
  },
  titleWrap: {
    flex: 1,
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  netRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  netDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    flex: 1,
  },
  rightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    backgroundColor: colors.surfaceMuted,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  logsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border,
  },
  logsBtnText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
});
