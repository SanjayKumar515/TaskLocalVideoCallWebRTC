import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../theme/colors';
import type { PermissionStatus } from '../types/p2p';

interface Props {
  permissions: PermissionStatus;
  onRequestPermissions: () => void;
  onOpenSettings: () => void;
}

export function PermissionBanner({
  permissions,
  onRequestPermissions,
  onOpenSettings,
}: Props) {
  if (permissions.allGranted) {
    return null;
  }

  const missingList = [
    !permissions.camera ? 'Camera' : null,
    !permissions.microphone ? 'Microphone' : null,
    !permissions.localNetwork ? 'Local Network' : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <View style={styles.banner}>
      <View style={styles.dot} />
      <View style={styles.textWrap}>
        <Text style={styles.title}>{missingList} Permission Needed</Text>
        <Text style={styles.desc}>
          {permissions.neverAskAgain
            ? 'Denied permanently. Open Android Settings to allow access.'
            : 'Required for local LAN discovery and peer-to-peer video calls.'}
        </Text>
      </View>

      <View style={styles.actions}>
        {permissions.neverAskAgain ? (
          <TouchableOpacity
            style={styles.grantBtn}
            onPress={onOpenSettings}
            activeOpacity={0.8}>
            <Text style={styles.grantText}>Settings</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.grantBtn}
            onPress={onRequestPermissions}
            activeOpacity={0.8}>
            <Text style={styles.grantText}>Allow</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: 18,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.45)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.warning,
  },
  textWrap: {
    flex: 1,
  },
  title: {
    color: colors.warning,
    fontSize: 13,
    fontWeight: '700',
  },
  desc: {
    color: colors.textSecondary,
    fontSize: 11.5,
    marginTop: 2,
    lineHeight: 16,
  },
  actions: {
    flexDirection: 'row',
    gap: 6,
  },
  grantBtn: {
    backgroundColor: colors.warning,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
  },
  grantText: {
    color: '#070C18',
    fontSize: 12,
    fontWeight: '800',
  },
  settingsBtn: {
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
  },
  settingsText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
  },
});
