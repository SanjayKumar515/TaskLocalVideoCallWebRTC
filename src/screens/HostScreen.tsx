import React, { useState } from 'react';
import {
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  CameraIcon,
  ChevronRightIcon,
  CopyIcon,
  FlipCameraIcon,
  PlayIcon,
  RouterIcon,
  WifiGlyph,
} from '../components/Icons';
import { VideoRenderer } from '../components/VideoRenderer';
import { DEFAULT_SIGNALING_PORT } from '../native/P2PVideoCallBridge';
import { colors } from '../theme/colors';
import type { ConnectionStatus, LocalMediaState, ServerState } from '../types/p2p';

interface Props {
  serverState: ServerState;
  connectionStatus: ConnectionStatus;
  connectionMessage: string;
  peerName: string;
  peerIp: string;
  localPreviewActive: boolean;
  localMedia: LocalMediaState;
  lastError: string | null;
  onStartServer: (port: number) => void;
  onStopServer: () => void;
  onStartPreview: () => void;
  onStopPreview: () => void;
  onSwitchCamera: () => void;
  onToggleCamera: () => void;
  onCopyText: (text: string, label: string) => void;
}

export function HostScreen({
  serverState,
  connectionStatus,
  connectionMessage,
  peerName,
  peerIp,
  localPreviewActive,
  localMedia,
  lastError,
  onStartServer,
  onStopServer,
  onStartPreview,
  onStopPreview,
  onSwitchCamera,
  onToggleCamera,
  onCopyText,
}: Props) {
  const [portInput, setPortInput] = useState(String(DEFAULT_SIGNALING_PORT));
  const [portError, setPortError] = useState<string | null>(null);

  const handleToggleServer = () => {
    if (serverState.running) {
      onStopServer();
      return;
    }
    const parsed = parseInt(portInput, 10);
    if (!Number.isFinite(parsed) || parsed < 1024 || parsed > 65535) {
      setPortError('Port must be between 1024 and 65535');
      return;
    }
    setPortError(null);
    onStartServer(parsed);
  };

  const handleShareDetails = () => {
    if (!serverState.running) return;
    Share.share({
      message: `LANMeet Host Details\nIP: ${serverState.ip}\nPort: ${serverState.port}\nRoom ID: ${serverState.roomId}`,
    }).catch(() => {});
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* Hero Server Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={[styles.glowOuter, serverState.running && styles.glowOuterActive]}>
            <View style={[styles.glowInner, serverState.running && styles.glowInnerActive]}>
              <WifiGlyph
                color={serverState.running ? colors.success : colors.primaryBright}
              />
            </View>
          </View>
          <View style={styles.heroTextWrap}>
            <Text style={styles.heroTitle}>
              {serverState.running ? 'Room Server Active' : 'Host Local Server'}
            </Text>
            <Text style={styles.heroSubtitle}>
              {serverState.running
                ? 'Broadcasting on LAN via WebSocket & Android NSD'
                : 'Start a local signaling server to accept incoming calls'}
            </Text>
          </View>
        </View>

        <View style={styles.controlsRow}>
          <View style={styles.portWrap}>
            <Text style={styles.inputLabel}>Port</Text>
            <TextInput
              style={[styles.portInput, serverState.running && styles.inputDisabled]}
              value={portInput}
              onChangeText={val => {
                setPortInput(val);
                if (portError) setPortError(null);
              }}
              keyboardType="number-pad"
              editable={!serverState.running}
              placeholder="8888"
              placeholderTextColor={colors.textMuted}
            />
          </View>

          <TouchableOpacity
            style={[
              styles.serverActionCard,
              serverState.running ? styles.stopActionCard : styles.startActionCard,
            ]}
            onPress={handleToggleServer}
            activeOpacity={0.85}>
            <View
              style={
                serverState.running ? styles.stopHighlight : styles.startHighlight
              }
            />
            <View style={styles.actionBadge}>
              {serverState.running ? (
                <View style={styles.stopSquare} />
              ) : (
                <PlayIcon color={colors.white} />
              )}
            </View>
            <Text style={styles.actionText}>
              {serverState.running ? 'Stop Server' : 'Start Server'}
            </Text>
            <ChevronRightIcon color={colors.white} />
          </TouchableOpacity>
        </View>

        {portError ? <Text style={styles.errorText}>{portError}</Text> : null}
        {lastError ? <Text style={styles.errorText}>{lastError}</Text> : null}
      </View>

      {/* Connection Details when Running */}
      {serverState.running ? (
        <View style={styles.frostedCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardHeading}>Room & Connection Details</Text>
            <TouchableOpacity
              style={styles.pillBtn}
              onPress={handleShareDetails}
              activeOpacity={0.8}>
              <Text style={styles.pillBtnText}>Share</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.roomHeroBox}
            onPress={() => onCopyText(serverState.roomId, 'Copied Room ID')}
            activeOpacity={0.8}>
            <View style={styles.roomTopRow}>
              <Text style={styles.roomKicker}>ROOM ID • TAP TO COPY</Text>
              <CopyIcon color={colors.primaryBright} />
            </View>
            <Text style={styles.roomCode}>{serverState.roomId}</Text>
          </TouchableOpacity>

          <View style={styles.specsBar}>
            <TouchableOpacity
              style={styles.specCol}
              disabled={!serverState.ip}
              onPress={() => serverState.ip && onCopyText(serverState.ip, 'Copied Host IP')}>
              <Text style={styles.specLabel}>Host IP</Text>
              <View style={styles.specValueRow}>
                <Text style={styles.specValue}>{serverState.ip || 'No IP'}</Text>
                {serverState.ip ? <CopyIcon color={colors.primaryBright} /> : null}
              </View>
            </TouchableOpacity>

            <View style={styles.specDivider} />

            <View style={styles.specColSmall}>
              <Text style={styles.specLabel}>Port</Text>
              <Text style={styles.specValue}>{serverState.port}</Text>
            </View>

            <View style={styles.specDivider} />

            <View style={styles.specCol}>
              <Text style={styles.specLabel}>NSD Status</Text>
              <Text style={styles.specValue} numberOfLines={1}>
                {serverState.nsdServiceName ? 'Broadcasting' : 'Manual IP Ready'}
              </Text>
            </View>
          </View>

          {serverState.allIps.length > 1 ? (
            <Text style={styles.allIpsText}>
              Other interfaces: {serverState.allIps.join(' • ')}
            </Text>
          ) : null}
        </View>
      ) : null}

      {/* Connected Client Status */}
      <View style={styles.frostedCard}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardHeading}>Client Connection</Text>
          <View
            style={[
              styles.stateChip,
              connectionStatus === 'connected' ? styles.chipSuccess : styles.chipIdle,
            ]}>
            <View
              style={[
                styles.chipDot,
                {
                  backgroundColor:
                    connectionStatus === 'connected' ? colors.success : colors.textMuted,
                },
              ]}
            />
            <Text style={styles.chipText}>
              {connectionStatus === 'connected' ? 'JOINED' : 'WAITING'}
            </Text>
          </View>
        </View>

        <View style={styles.peerRow}>
          <View style={styles.peerIconCircle}>
            <RouterIcon
              color={connectionStatus === 'connected' ? colors.success : colors.primary}
            />
          </View>
          <View style={styles.peerTextWrap}>
            <Text style={styles.peerTitle}>
              {connectionStatus === 'connected' ? peerName : 'Awaiting Incoming Client'}
            </Text>
            <Text style={styles.peerSub}>
              {connectionStatus === 'connected'
                ? `${peerIp} • Ready for incoming call request`
                : connectionMessage}
            </Text>
          </View>
        </View>
      </View>

      {/* Camera Preview Card */}
      <View style={styles.frostedCard}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardHeading}>Camera Preview</Text>
          <TouchableOpacity
            style={styles.pillBtn}
            onPress={localPreviewActive ? onStopPreview : onStartPreview}
            activeOpacity={0.8}>
            <Text style={styles.pillBtnText}>
              {localPreviewActive ? 'Stop Preview' : 'Test Camera'}
            </Text>
          </TouchableOpacity>
        </View>

        {localPreviewActive ? (
          <View style={styles.previewFrame}>
            {localMedia.cameraEnabled ? (
              <VideoRenderer
                streamType="local"
                mirror={localMedia.isFrontCamera}
                objectFit="cover"
                style={styles.previewVideo}
              />
            ) : (
              <View style={styles.camOffPlaceholder}>
                <Text style={styles.camOffText}>Camera Disabled</Text>
              </View>
            )}

            <View style={styles.previewOverlayBar}>
              <TouchableOpacity style={styles.overlayPill} onPress={onSwitchCamera}>
                <FlipCameraIcon color={colors.white} />
                <Text style={styles.overlayPillText}>
                  {localMedia.isFrontCamera ? 'Front' : 'Rear'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.overlayPill} onPress={onToggleCamera}>
                <CameraIcon color={colors.white} active={localMedia.cameraEnabled} />
                <Text style={styles.overlayPillText}>
                  {localMedia.cameraEnabled ? 'Cam On' : 'Cam Off'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <Text style={styles.previewHint}>
            Tap "Test Camera" to check Camera & Microphone permissions and preview your framing.
          </Text>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 28,
    gap: 14,
  },
  heroCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  glowOuter: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(59, 130, 246, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glowOuterActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
  },
  glowInner: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(56, 189, 248, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glowInnerActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.22)',
  },
  heroTextWrap: {
    flex: 1,
  },
  heroTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  heroSubtitle: {
    color: colors.textSecondary,
    fontSize: 12.5,
    marginTop: 3,
    lineHeight: 17,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    marginTop: 16,
  },
  portWrap: {
    width: 88,
  },
  inputLabel: {
    color: colors.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
    marginBottom: 5,
  },
  portInput: {
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 13,
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  inputDisabled: {
    opacity: 0.6,
  },
  serverActionCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
    overflow: 'hidden',
  },
  startActionCard: {
    backgroundColor: colors.hostCardBg,
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.45)',
  },
  stopActionCard: {
    backgroundColor: colors.dangerCardBg,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.45)',
  },
  startHighlight: {
    position: 'absolute',
    top: -24,
    left: -14,
    width: 140,
    height: 84,
    borderRadius: 50,
    backgroundColor: colors.hostCardAccent,
    opacity: 0.4,
  },
  stopHighlight: {
    position: 'absolute',
    top: -24,
    left: -14,
    width: 140,
    height: 84,
    borderRadius: 50,
    backgroundColor: colors.dangerCardAccent,
    opacity: 0.4,
  },
  actionBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopSquare: {
    width: 12,
    height: 12,
    borderRadius: 2.5,
    backgroundColor: colors.white,
  },
  actionText: {
    flex: 1,
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 12,
    marginTop: 10,
    fontWeight: '600',
  },
  frostedCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardHeading: {
    color: colors.text,
    fontSize: 15.5,
    fontWeight: '700',
  },
  pillBtn: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.infoSoft,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  pillBtnText: {
    color: colors.primaryBright,
    fontSize: 12,
    fontWeight: '700',
  },
  roomHeroBox: {
    marginTop: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: 'rgba(22, 82, 217, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.4)',
    alignItems: 'center',
  },
  roomTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  roomKicker: {
    color: colors.primaryBright,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  roomCode: {
    color: colors.text,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 6,
    marginTop: 4,
  },
  specsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 12,
    gap: 10,
  },
  specCol: {
    flex: 1.2,
  },
  specColSmall: {
    flex: 0.6,
  },
  specDivider: {
    width: 1,
    height: 24,
    backgroundColor: colors.border,
  },
  specLabel: {
    color: colors.textMuted,
    fontSize: 10.5,
    fontWeight: '600',
  },
  specValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  specValue: {
    color: colors.text,
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 2,
  },
  allIpsText: {
    color: colors.textSecondary,
    fontSize: 11.5,
    marginTop: 10,
  },
  stateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipSuccess: {
    backgroundColor: colors.successSoft,
    borderColor: colors.success,
  },
  chipIdle: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
  },
  chipDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  chipText: {
    color: colors.text,
    fontSize: 10,
    fontWeight: '700',
  },
  peerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
  },
  peerIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  peerTextWrap: {
    flex: 1,
  },
  peerTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  peerSub: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  previewFrame: {
    height: 230,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#000',
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  previewVideo: {
    flex: 1,
  },
  camOffPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  camOffText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  previewOverlayBar: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
  },
  overlayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  overlayPillText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  previewHint: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 8,
  },
});
