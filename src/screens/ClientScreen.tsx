import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  ChevronRightIcon,
  FlipCameraIcon,
  PlayIcon,
  RefreshIcon,
  RouterIcon,
  UsersIcon,
  WifiGlyph,
} from '../components/Icons';
import { VideoRenderer } from '../components/VideoRenderer';
import { DEFAULT_SIGNALING_PORT } from '../native/P2PVideoCallBridge';
import { colors } from '../theme/colors';
import type {
  CallState,
  ConnectionStatus,
  DiscoveredHost,
  LocalMediaState,
  RecentHost,
} from '../types/p2p';

interface Props {
  discoveredHosts: DiscoveredHost[];
  isDiscovering: boolean;
  recentHost: RecentHost | null;
  connectionStatus: ConnectionStatus;
  connectionMessage: string;
  peerName: string;
  peerIp: string;
  joinedRoomId: string;
  callState: CallState;
  callStatusReason: string;
  localPreviewActive: boolean;
  localMedia: LocalMediaState;
  lastError: string | null;
  onStartDiscovery: () => void;
  onStopDiscovery: () => void;
  onConnect: (ip: string, port: number, roomId: string) => void;
  onDisconnect: () => void;
  onReconnect: () => void;
  onStartCall: () => void;
  onStartPreview: () => void;
  onStopPreview: () => void;
  onSwitchCamera: () => void;
}

const IPV4_REGEX =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

export function ClientScreen({
  discoveredHosts,
  isDiscovering,
  recentHost,
  connectionStatus,
  connectionMessage,
  peerName,
  peerIp,
  joinedRoomId,
  callState,
  callStatusReason,
  localPreviewActive,
  localMedia,
  lastError,
  onStartDiscovery,
  onStopDiscovery,
  onConnect,
  onDisconnect,
  onReconnect,
  onStartCall,
  onStartPreview,
  onStopPreview,
  onSwitchCamera,
}: Props) {
  const [ipInput, setIpInput] = useState('');
  const [portInput, setPortInput] = useState(String(DEFAULT_SIGNALING_PORT));
  const [roomInput, setRoomInput] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const isConnected = connectionStatus === 'connected';
  const isConnecting = connectionStatus === 'connecting' || connectionStatus === 'reconnecting';

  const handleManualConnect = () => {
    const cleanIp = ipInput.trim();
    if (!IPV4_REGEX.test(cleanIp)) {
      setValidationError('Enter a valid local IPv4 address (e.g. 192.168.1.42)');
      return;
    }
    const parsedPort = parseInt(portInput, 10);
    if (!Number.isFinite(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      setValidationError('Enter a valid port (1 - 65535)');
      return;
    }
    setValidationError(null);
    onConnect(cleanIp, parsedPort, roomInput.trim().toUpperCase());
  };

  const handlePickHost = (ip: string, port: number, roomId: string) => {
    setValidationError(null);
    setIpInput(ip);
    setPortInput(String(port));
    setRoomInput(roomId);
    onConnect(ip, port, roomId);
  };

  const statusDotColor =
    connectionStatus === 'connected'
      ? colors.success
      : connectionStatus === 'connecting' || connectionStatus === 'reconnecting'
      ? colors.warning
      : connectionStatus === 'failed'
      ? colors.danger
      : colors.textMuted;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* Nearby Hosts NSD Card */}
      <View style={styles.frostedCard}>
        <View style={styles.rowBetween}>
          <View style={styles.discoveryLeft}>
            <View style={styles.glowCircle}>
              <WifiGlyph color={colors.primaryBright} />
            </View>
            <View>
              <Text style={styles.cardHeading}>Nearby Hosts (NSD)</Text>
              <Text style={styles.cardSub}>
                {isDiscovering ? 'Scanning local Wi-Fi / hotspot...' : 'Tap refresh to scan LAN'}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.refreshCircle}
            onPress={isDiscovering ? onStopDiscovery : onStartDiscovery}
            activeOpacity={0.75}>
            {isDiscovering ? (
              <ActivityIndicator size="small" color={colors.primaryBright} />
            ) : (
              <RefreshIcon color={colors.primaryBright} />
            )}
          </TouchableOpacity>
        </View>

        {discoveredHosts.length === 0 ? (
          <Text style={styles.emptyHint}>
            {isDiscovering
              ? 'Listening for Host broadcasts on _p2pvideo._tcp. You can also connect manually below.'
              : 'No Hosts discovered yet. Tap the refresh button or enter the Host IP below.'}
          </Text>
        ) : (
          <View style={styles.hostList}>
            {discoveredHosts.map(host => (
              <TouchableOpacity
                key={host.serviceName}
                style={styles.discoveredCard}
                onPress={() => handlePickHost(host.ip, host.port, host.roomId)}
                activeOpacity={0.85}>
                <View style={styles.discoveredHighlight} />
                <View style={styles.hostIconCircle}>
                  <RouterIcon color={colors.white} />
                </View>
                <View style={styles.hostInfo}>
                  <Text style={styles.hostName}>{host.hostName}</Text>
                  <Text style={styles.hostMeta}>
                    {host.ip}:{host.port} • Room {host.roomId || 'Direct'}
                  </Text>
                </View>
                <ChevronRightIcon color={colors.white} />
              </TouchableOpacity>
            ))}
          </View>
        )}

        {recentHost && !isConnected ? (
          <TouchableOpacity
            style={styles.recentPill}
            onPress={() => handlePickHost(recentHost.ip, recentHost.port, recentHost.roomId)}
            activeOpacity={0.8}>
            <Text style={styles.recentPillText}>
              Reconnect Recent: {recentHost.hostName} ({recentHost.ip}:{recentHost.port})
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Manual Connection Card */}
      <View style={styles.frostedCard}>
        <Text style={styles.cardHeading}>Enter Host IP & Room</Text>

        <View style={styles.inputRow}>
          <View style={styles.ipField}>
            <Text style={styles.label}>Host IP Address</Text>
            <TextInput
              style={styles.input}
              value={ipInput}
              onChangeText={val => {
                setIpInput(val);
                if (validationError) setValidationError(null);
              }}
              placeholder="e.g. 192.168.1.42"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              keyboardType="numbers-and-punctuation"
              editable={!isConnected}
            />
          </View>
          <View style={styles.portField}>
            <Text style={styles.label}>Port</Text>
            <TextInput
              style={styles.input}
              value={portInput}
              onChangeText={val => {
                setPortInput(val);
                if (validationError) setValidationError(null);
              }}
              placeholder="8888"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              editable={!isConnected}
            />
          </View>
        </View>

        <Text style={[styles.label, styles.roomLabelSpacing]}>
          Room ID (Optional for direct IP)
        </Text>
        <TextInput
          style={styles.input}
          value={roomInput}
          onChangeText={val => setRoomInput(val.toUpperCase())}
          placeholder="e.g. A7K9P2"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="characters"
          editable={!isConnected}
        />

        {validationError ? <Text style={styles.errorText}>{validationError}</Text> : null}

        <View style={styles.btnRow}>
          {!isConnected ? (
            <TouchableOpacity
              style={[
                styles.connectActionCard,
                (isConnecting || !ipInput.trim()) && styles.disabledBtn,
              ]}
              disabled={isConnecting || !ipInput.trim()}
              onPress={handleManualConnect}
              activeOpacity={0.85}>
              <View style={styles.connectHighlight} />
              <View style={styles.actionCircle}>
                <UsersIcon color={colors.white} />
              </View>
              <Text style={styles.actionText}>
                {isConnecting ? 'Connecting...' : 'Connect to Host'}
              </Text>
              <ChevronRightIcon color={colors.white} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.connectActionCard, styles.disconnectCard]}
              onPress={onDisconnect}
              activeOpacity={0.85}>
              <View style={styles.disconnectHighlight} />
              <Text style={styles.actionTextCenter}>Disconnect from Host</Text>
            </TouchableOpacity>
          )}

          {(connectionStatus === 'disconnected' || connectionStatus === 'failed') &&
          ipInput.trim().length > 0 ? (
            <TouchableOpacity
              style={styles.reconnectPillBtn}
              onPress={onReconnect}
              activeOpacity={0.8}>
              <RefreshIcon color={colors.warning} />
              <Text style={styles.reconnectBtnText}>Retry</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.statusBar}>
          <View style={[styles.statusDot, { backgroundColor: statusDotColor }]} />
          <Text style={styles.statusLabel}>{connectionMessage}</Text>
        </View>
        {callState === 'rejected' ? (
          <Text style={styles.rejectedText}>Last call declined: {callStatusReason}</Text>
        ) : null}
        {lastError ? <Text style={styles.errorText}>{lastError}</Text> : null}
      </View>

      {/* Joined Room & Call CTA */}
      {isConnected ? (
        <View style={[styles.frostedCard, styles.readyCard]}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.cardHeading}>Room {joinedRoomId} Joined</Text>
              <Text style={styles.cardSub}>
                Host: {peerName} ({peerIp})
              </Text>
            </View>
            <TouchableOpacity
              style={styles.pillBtn}
              onPress={localPreviewActive ? onStopPreview : onStartPreview}>
              <Text style={styles.pillBtnText}>
                {localPreviewActive ? 'Hide Cam' : 'Preview'}
              </Text>
            </TouchableOpacity>
          </View>

          {localPreviewActive ? (
            <View style={styles.previewFrame}>
              <VideoRenderer
                streamType="local"
                mirror={localMedia.isFrontCamera}
                objectFit="cover"
                style={styles.previewVideo}
              />
              <View style={styles.previewOverlayBar}>
                <TouchableOpacity style={styles.overlayPill} onPress={onSwitchCamera}>
                  <FlipCameraIcon color={colors.white} />
                  <Text style={styles.overlayPillText}>
                    {localMedia.isFrontCamera ? 'Front' : 'Rear'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          <TouchableOpacity
            style={styles.startCallCard}
            onPress={onStartCall}
            activeOpacity={0.86}>
            <View style={styles.startCallHighlight} />
            <View style={styles.actionCircle}>
              <PlayIcon color={colors.white} />
            </View>
            <View style={styles.callCtaTextWrap}>
              <Text style={styles.callBtnTitle}>Start Video Call</Text>
              <Text style={styles.callBtnSub}>Ring {peerName} over local P2P</Text>
            </View>
            <ChevronRightIcon color={colors.white} />
          </TouchableOpacity>
        </View>
      ) : null}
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
  frostedCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  readyCard: {
    borderColor: 'rgba(16, 185, 129, 0.5)',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  discoveryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flex: 1,
  },
  glowCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.infoSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeading: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  cardSub: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  refreshCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.infoSoft,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyHint: {
    color: colors.textSecondary,
    fontSize: 12.5,
    marginTop: 12,
    lineHeight: 18,
  },
  hostList: {
    marginTop: 14,
    gap: 10,
  },
  discoveredCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 16,
    backgroundColor: colors.clientCardBg,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.4)',
    gap: 12,
    overflow: 'hidden',
  },
  discoveredHighlight: {
    position: 'absolute',
    top: -22,
    left: -14,
    width: 150,
    height: 90,
    borderRadius: 55,
    backgroundColor: colors.clientCardAccent,
    opacity: 0.45,
  },
  hostIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hostInfo: {
    flex: 1,
  },
  hostName: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  hostMeta: {
    color: 'rgba(248, 250, 252, 0.84)',
    fontSize: 12,
    marginTop: 2,
  },
  recentPill: {
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  recentPillText: {
    color: colors.primaryBright,
    fontSize: 12,
    fontWeight: '600',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  ipField: {
    flex: 2,
  },
  portField: {
    flex: 1,
  },
  roomLabelSpacing: {
    marginTop: 10,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 5,
  },
  input: {
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  connectActionCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.hostCardBg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.45)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
    overflow: 'hidden',
  },
  connectHighlight: {
    position: 'absolute',
    top: -22,
    left: -14,
    width: 150,
    height: 90,
    borderRadius: 55,
    backgroundColor: colors.hostCardAccent,
    opacity: 0.42,
  },
  disconnectCard: {
    backgroundColor: colors.dangerCardBg,
    borderColor: 'rgba(248, 113, 113, 0.45)',
  },
  disconnectHighlight: {
    position: 'absolute',
    top: -22,
    left: -14,
    width: 150,
    height: 90,
    borderRadius: 55,
    backgroundColor: colors.dangerCardAccent,
    opacity: 0.4,
  },
  disabledBtn: {
    opacity: 0.48,
  },
  actionCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    flex: 1,
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  actionTextCenter: {
    flex: 1,
    color: colors.white,
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  reconnectPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.warningSoft,
    borderWidth: 1,
    borderColor: colors.warning,
  },
  reconnectBtnText: {
    color: colors.warning,
    fontSize: 13,
    fontWeight: '700',
  },
  statusBar: {
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusLabel: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  rejectedText: {
    color: colors.warning,
    fontSize: 12,
    marginTop: 6,
    fontWeight: '600',
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 12,
    marginTop: 8,
    fontWeight: '600',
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
  previewFrame: {
    height: 190,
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
  previewOverlayBar: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    alignItems: 'center',
  },
  overlayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  overlayPillText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  startCallCard: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.clientCardBg,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.45)',
    paddingHorizontal: 16,
    paddingVertical: 15,
    gap: 12,
    overflow: 'hidden',
  },
  startCallHighlight: {
    position: 'absolute',
    top: -26,
    left: -14,
    width: 170,
    height: 100,
    borderRadius: 65,
    backgroundColor: colors.clientCardAccent,
    opacity: 0.48,
  },
  callCtaTextWrap: {
    flex: 1,
  },
  callBtnTitle: {
    color: colors.white,
    fontSize: 17,
    fontWeight: '800',
  },
  callBtnSub: {
    color: 'rgba(248, 250, 252, 0.84)',
    fontSize: 12,
    marginTop: 2,
  },
});
