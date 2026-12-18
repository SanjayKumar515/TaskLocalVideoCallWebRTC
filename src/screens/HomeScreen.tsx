import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  BookIcon,
  ChevronRightIcon,
  PlayIcon,
  RefreshIcon,
  RouterIcon,
  UsersIcon,
  WifiGlyph,
} from '../components/Icons';
import { QuickGuideModal } from '../components/QuickGuideModal';
import { colors } from '../theme/colors';
import type { AppMode, NetworkInfo } from '../types/p2p';

interface Props {
  networkInfo: NetworkInfo;
  onSelectMode: (mode: AppMode) => void;
  onRefreshNetwork: () => void;
  onCopyIp: (ip: string) => void;
}

export function HomeScreen({
  networkInfo,
  onSelectMode,
  onRefreshNetwork,
  onCopyIp,
}: Props) {
  const [guideOpen, setGuideOpen] = useState(false);
  const ifaceCount = networkInfo.allIps.length;
  const ifaceLabel =
    ifaceCount > 1
      ? `${ifaceCount} Local Interfaces`
      : ifaceCount === 1
      ? networkInfo.deviceName || '1 Local Interface'
      : 'No Interface';

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* Center Glowing Wi-Fi Hero */}
      <View style={styles.heroSection}>
        <View style={styles.glowOuter}>
          <View style={styles.glowMiddle}>
            <View style={styles.glowInner}>
              <WifiGlyph
                color={networkInfo.isConnected ? colors.primaryBright : colors.textMuted}
                large
              />
            </View>
          </View>
        </View>

        <Text style={styles.title}>Local Peer-to-Peer{'\n'}Video Calling</Text>
        <Text style={styles.subtitle}>Connect. Call. Share.</Text>
      </View>

      {/* Frosted Network Status Bar */}
      <View style={styles.networkPill}>
        <TouchableOpacity
          style={styles.netLeft}
          activeOpacity={0.75}
          disabled={!networkInfo.localIp}
          onPress={() => networkInfo.localIp && onCopyIp(networkInfo.localIp)}>
          <WifiGlyph color={networkInfo.isConnected ? colors.primaryBright : colors.danger} />
          <View>
            <Text style={styles.netTitle}>
              {networkInfo.isConnected ? networkInfo.transportType : 'Offline'}
            </Text>
            <Text style={styles.netIp}>
              {networkInfo.localIp || 'Enable Wi-Fi / Hotspot'}
            </Text>
          </View>
        </TouchableOpacity>

        <View style={styles.divider} />

        <View style={styles.netMiddle}>
          <RouterIcon color={colors.primary} />
          <Text style={styles.netMeta} numberOfLines={1}>
            {ifaceLabel}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.refreshCircle}
          onPress={onRefreshNetwork}
          activeOpacity={0.75}>
          <RefreshIcon color={colors.primaryBright} />
        </TouchableOpacity>
      </View>

      {/* Primary Action Cards */}
      <View style={styles.cardsStack}>
        <TouchableOpacity
          style={[styles.actionCard, styles.hostCard]}
          onPress={() => onSelectMode('host')}
          activeOpacity={0.86}>
          <View style={styles.hostCardHighlight} />
          <View style={styles.hostIconBadge}>
            <PlayIcon color={colors.white} />
          </View>
          <View style={styles.cardTextWrap}>
            <Text style={styles.cardTitle}>Start a Video Call</Text>
            <Text style={styles.cardSubtitle}>Host a room and share your link</Text>
          </View>
          <ChevronRightIcon color={colors.white} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionCard, styles.clientCard]}
          onPress={() => onSelectMode('client')}
          activeOpacity={0.86}>
          <View style={styles.clientCardHighlight} />
          <View style={styles.clientIconBadge}>
            <UsersIcon color={colors.white} />
          </View>
          <View style={styles.cardTextWrap}>
            <Text style={styles.cardTitle}>Join a Call</Text>
            <Text style={styles.cardSubtitle}>Enter IP and join the room</Text>
          </View>
          <ChevronRightIcon color={colors.white} />
        </TouchableOpacity>
      </View>

      {/* Bottom Quick Guide Trigger */}
      <TouchableOpacity
        style={styles.guideFooter}
        onPress={() => setGuideOpen(true)}
        activeOpacity={0.75}>
        <View style={styles.hairline} />
        <View style={styles.guideCenter}>
          <BookIcon color={colors.textSecondary} />
          <Text style={styles.guideText}>Same-Network Quick Guide</Text>
        </View>
        <View style={styles.hairline} />
      </TouchableOpacity>

      <QuickGuideModal visible={guideOpen} onClose={() => setGuideOpen(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 24,
    justifyContent: 'space-between',
    gap: 20,
  },
  heroSection: {
    alignItems: 'center',
    paddingTop: 6,
  },
  glowOuter: {
    width: 132,
    height: 132,
    borderRadius: 66,
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  glowMiddle: {
    width: 98,
    height: 98,
    borderRadius: 49,
    backgroundColor: 'rgba(56, 189, 248, 0.11)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glowInner: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(59, 130, 246, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: colors.text,
    fontSize: 27,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 33,
    letterSpacing: -0.4,
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 15,
    fontWeight: '500',
    marginTop: 8,
  },
  networkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceCard,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  netLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  netTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  netIp: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 1,
  },
  divider: {
    width: 1,
    height: 28,
    backgroundColor: colors.border,
  },
  netMiddle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  netMeta: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  refreshCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.infoSoft,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardsStack: {
    gap: 14,
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 20,
    gap: 14,
    overflow: 'hidden',
    elevation: 6,
  },
  hostCard: {
    backgroundColor: colors.hostCardBg,
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.45)',
  },
  hostCardHighlight: {
    position: 'absolute',
    top: -32,
    left: -18,
    width: 210,
    height: 120,
    borderRadius: 80,
    backgroundColor: colors.hostCardAccent,
    opacity: 0.42,
  },
  clientCard: {
    backgroundColor: colors.clientCardBg,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.4)',
  },
  clientCardHighlight: {
    position: 'absolute',
    top: -32,
    left: -18,
    width: 210,
    height: 120,
    borderRadius: 80,
    backgroundColor: colors.clientCardAccent,
    opacity: 0.48,
  },
  hostIconBadge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clientIconBadge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTextWrap: {
    flex: 1,
  },
  cardTitle: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '800',
  },
  cardSubtitle: {
    color: 'rgba(248, 250, 252, 0.84)',
    fontSize: 13,
    marginTop: 3,
  },
  guideFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 6,
  },
  hairline: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  guideCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  guideText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
});
