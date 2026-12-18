import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  CameraIcon,
  FlipCameraIcon,
  MicIcon,
  PhoneIcon,
  SpeakerIcon,
} from '../components/Icons';
import { VideoRenderer } from '../components/VideoRenderer';
import { colors } from '../theme/colors';
import type {
  AppMode,
  AudioInterruptionState,
  CallState,
  CallStats,
  LocalMediaState,
  RemoteMediaState,
} from '../types/p2p';

interface Props {
  mode: AppMode;
  peerName: string;
  joinedRoomId: string;
  callState: CallState;
  callStatusReason: string;
  callDurationSec: number;
  callStats: CallStats;
  localMedia: LocalMediaState;
  remoteMedia: RemoteMediaState;
  audioInterruption: AudioInterruptionState;
  lastError: string | null;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onSwitchCamera: () => void;
  onToggleSpeaker: () => void;
  onReconnect: () => void;
  onEndCall: () => void;
}

const PIP_WIDTH = 114;
const PIP_HEIGHT = 160;

function formatDuration(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ActiveCallScreen({
  mode,
  peerName,
  joinedRoomId,
  callState,
  callStatusReason,
  callDurationSec,
  callStats,
  localMedia,
  remoteMedia,
  audioInterruption,
  lastError,
  onToggleMic,
  onToggleCamera,
  onSwitchCamera,
  onToggleSpeaker,
  onReconnect,
  onEndCall,
}: Props) {
  const [isSwapped, setIsSwapped] = useState(false);
  const [statsExpanded, setStatsExpanded] = useState(false);

  const windowDims = Dimensions.get('window');
  const initialX = Math.max(16, windowDims.width - PIP_WIDTH - 16);
  const initialY = Math.max(120, windowDims.height - PIP_HEIGHT - 128);

  const pipPan = useRef(new Animated.ValueXY({ x: initialX, y: initialY })).current;
  const pipOffsetRef = useRef({ x: initialX, y: initialY });

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4,
        onPanResponderGrant: () => {
          pipPan.setOffset(pipOffsetRef.current);
          pipPan.setValue({ x: 0, y: 0 });
        },
        onPanResponderMove: Animated.event([null, { dx: pipPan.x, dy: pipPan.y }], {
          useNativeDriver: false,
        }),
        onPanResponderRelease: (_, gesture) => {
          pipPan.flattenOffset();
          const maxX = Math.max(12, Dimensions.get('window').width - PIP_WIDTH - 12);
          const maxY = Math.max(96, Dimensions.get('window').height - PIP_HEIGHT - 118);
          const rawX = pipOffsetRef.current.x + gesture.dx;
          const rawY = pipOffsetRef.current.y + gesture.dy;

          const movedDistance = Math.hypot(gesture.dx, gesture.dy);
          if (movedDistance < 6) {
            setIsSwapped(prev => !prev);
            Animated.spring(pipPan, {
              toValue: pipOffsetRef.current,
              useNativeDriver: false,
            }).start();
            return;
          }

          // Snap horizontally to nearest screen edge
          const snappedX = rawX + PIP_WIDTH / 2 < Dimensions.get('window').width / 2 ? 12 : maxX;
          const clampedY = Math.min(Math.max(rawY, 96), maxY);
          pipOffsetRef.current = { x: snappedX, y: clampedY };
          Animated.spring(pipPan, {
            toValue: { x: snappedX, y: clampedY },
            useNativeDriver: false,
            friction: 7,
          }).start();
        },
      }),
    [pipPan],
  );

  const mainStream: 'local' | 'remote' = isSwapped ? 'local' : 'remote';
  const pipStream: 'local' | 'remote' = isSwapped ? 'remote' : 'local';

  const mainAvailable =
    mainStream === 'local'
      ? localMedia.cameraEnabled
      : remoteMedia.streamAvailable && remoteMedia.cameraEnabled;

  const pipAvailable =
    pipStream === 'local'
      ? localMedia.cameraEnabled
      : remoteMedia.streamAvailable && remoteMedia.cameraEnabled;

  const waitingMessage =
    callState === 'outgoing'
      ? `Ringing ${peerName || 'Host'}...`
      : callState === 'connecting'
      ? 'Negotiating direct WebRTC stream...'
      : callState === 'reconnecting'
      ? 'Connection lost — attempting to reconnect...'
      : 'Waiting for remote video...';

  return (
    <SafeAreaView style={styles.root}>
      {/* Fullscreen Main Video Stage */}
      <View style={styles.remoteStage}>
        {mainAvailable ? (
          <VideoRenderer
            key={`main-${mainStream}`}
            streamType={mainStream}
            mirror={mainStream === 'local' ? localMedia.isFrontCamera : false}
            zOrderMediaOverlay={false}
            objectFit="cover"
            style={styles.remoteVideo}
          />
        ) : (
          <View style={styles.waitingCenter}>
            <View style={styles.waitingGlowOuter}>
              <View style={styles.waitingGlowMiddle}>
                <View style={styles.waitingAvatar}>
                  <Text style={styles.waitingAvatarText}>
                    {(peerName || 'P').slice(0, 1).toUpperCase()}
                  </Text>
                </View>
              </View>
            </View>
            {callState !== 'active' ? (
              <ActivityIndicator size="small" color={colors.primaryBright} style={styles.spinner} />
            ) : null}
            <Text style={styles.waitingTitle}>
              {mainStream === 'local' ? 'You (Camera Off)' : peerName || 'Remote Peer'}
            </Text>
            <Text style={styles.waitingSubtitle}>
              {mainStream === 'remote' && remoteMedia.streamAvailable && !remoteMedia.cameraEnabled
                ? 'Remote camera is turned off'
                : waitingMessage}
            </Text>
          </View>
        )}
      </View>

      {/* Top Overlay Header */}
      <View style={styles.topOverlay}>
        <View style={styles.peerPill}>
          <View
            style={[
              styles.liveDot,
              {
                backgroundColor:
                  callState === 'active'
                    ? colors.success
                    : callState === 'reconnecting'
                    ? colors.warning
                    : colors.primary,
              },
            ]}
          />
          <View>
            <Text style={styles.peerTitle}>{peerName || 'LAN Peer'}</Text>
            <Text style={styles.peerSub}>
              Room {joinedRoomId || 'LAN'} •{' '}
              {callState === 'active' ? formatDuration(callDurationSec) : callState.toUpperCase()}
            </Text>
          </View>
        </View>

        <View style={styles.badgesColumn}>
          {callState === 'active' ? (
            <TouchableOpacity
              style={styles.statsPill}
              onPress={() => setStatsExpanded(prev => !prev)}
              activeOpacity={0.8}>
              <Text style={styles.statsPillText}>
                {callStats.rttMs >= 0 ? `${callStats.rttMs}ms • ` : ''}
                {callStats.videoHeight > 0 ? `${callStats.videoHeight}p` : 'Stats'}
              </Text>
            </TouchableOpacity>
          ) : null}

          {!remoteMedia.micEnabled ? (
            <View style={styles.remoteBadge}>
              <Text style={styles.remoteBadgeText}>Remote Muted</Text>
            </View>
          ) : null}

          {audioInterruption.interrupted ? (
            <View style={[styles.remoteBadge, styles.interruptedBadge]}>
              <Text style={[styles.remoteBadgeText, styles.interruptedBadgeText]}>
                Audio Focus Lost
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* Expandable Live WebRTC Stats Card */}
      {statsExpanded && callState === 'active' ? (
        <View style={styles.statsCard}>
          <Text style={styles.statsTitle}>Live WebRTC Telemetry (Host ICE)</Text>
          <Text style={styles.statsLine}>
            Video: {callStats.videoWidth}x{callStats.videoHeight} @ {callStats.fps} fps
          </Text>
          <Text style={styles.statsLine}>
            Bitrate: RX {callStats.rxKbps} kbps / TX {callStats.txKbps} kbps
          </Text>
          <Text style={styles.statsLine}>
            RTT: {callStats.rttMs >= 0 ? `${callStats.rttMs} ms` : 'Measuring...'} • Lost:{' '}
            {callStats.packetsLost}
          </Text>
          {callStats.localCandidateIp || callStats.remoteCandidateIp ? (
            <Text style={styles.statsLine}>
              ICE: {callStats.localCandidateIp || '?'} {'<->'} {callStats.remoteCandidateIp || '?'}
            </Text>
          ) : null}
        </View>
      ) : null}

      {/* Reconnecting Banner */}
      {callState === 'reconnecting' ? (
        <View style={styles.reconnectBanner}>
          <Text style={styles.reconnectText}>{callStatusReason}</Text>
          {mode === 'client' ? (
            <TouchableOpacity style={styles.retryBtn} onPress={onReconnect}>
              <Text style={styles.retryText}>Retry Now</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {lastError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{lastError}</Text>
        </View>
      ) : null}

      {/* Draggable Tap-to-Swap Floating PiP */}
      <Animated.View
        style={[
          styles.pipContainer,
          { transform: [{ translateX: pipPan.x }, { translateY: pipPan.y }] },
        ]}
        {...panResponder.panHandlers}>
        {pipAvailable ? (
          <VideoRenderer
            key={`pip-${pipStream}`}
            streamType={pipStream}
            mirror={pipStream === 'local' ? localMedia.isFrontCamera : false}
            zOrderMediaOverlay={true}
            objectFit="cover"
            style={styles.pipVideo}
          />
        ) : (
          <View style={styles.pipOff}>
            <Text style={styles.pipOffText}>
              {pipStream === 'local' ? 'Cam Off' : 'Waiting'}
            </Text>
          </View>
        )}
        <View style={styles.pipLabelBadge}>
          <Text style={styles.pipLabelText}>{pipStream === 'local' ? 'You' : 'Peer'}</Text>
        </View>
      </Animated.View>

      {/* Bottom Controls Dock */}
      <View style={styles.controlsDock}>
        <TouchableOpacity style={styles.controlItem} onPress={onToggleMic} activeOpacity={0.75}>
          <View style={[styles.iconCircle, !localMedia.micEnabled && styles.iconCircleWarn]}>
            <MicIcon color={colors.white} active={localMedia.micEnabled} />
          </View>
          <Text style={styles.controlLabel}>{localMedia.micEnabled ? 'Mute' : 'Unmute'}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.controlItem} onPress={onToggleCamera} activeOpacity={0.75}>
          <View style={[styles.iconCircle, !localMedia.cameraEnabled && styles.iconCircleWarn]}>
            <CameraIcon color={colors.white} active={localMedia.cameraEnabled} />
          </View>
          <Text style={styles.controlLabel}>
            {localMedia.cameraEnabled ? 'Cam Off' : 'Cam On'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.controlItem} onPress={onSwitchCamera} activeOpacity={0.75}>
          <View style={styles.iconCircle}>
            <FlipCameraIcon color={colors.white} />
          </View>
          <Text style={styles.controlLabel}>Flip</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.controlItem} onPress={onToggleSpeaker} activeOpacity={0.75}>
          <View style={[styles.iconCircle, !localMedia.speakerEnabled && styles.iconCircleWarn]}>
            <SpeakerIcon color={colors.white} active={localMedia.speakerEnabled} />
          </View>
          <Text style={styles.controlLabel}>
            {localMedia.speakerEnabled ? 'Speaker' : 'Earpiece'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.controlItem} onPress={onEndCall} activeOpacity={0.8}>
          <View style={[styles.iconCircle, styles.endCircle]}>
            <View style={styles.endIconRotate}>
              <PhoneIcon color={colors.white} />
            </View>
          </View>
          <Text style={styles.controlLabel}>End</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000',
  },
  remoteStage: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  remoteVideo: {
    flex: 1,
  },
  waitingCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  waitingGlowOuter: {
    width: 146,
    height: 146,
    borderRadius: 73,
    backgroundColor: 'rgba(37, 99, 235, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  waitingGlowMiddle: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: 'rgba(56, 189, 248, 0.13)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waitingAvatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.surfaceCard,
    borderWidth: 2,
    borderColor: colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waitingAvatarText: {
    color: colors.text,
    fontSize: 34,
    fontWeight: '800',
  },
  waitingTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '700',
  },
  spinner: {
    marginBottom: 12,
  },
  waitingSubtitle: {
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
  },
  topOverlay: {
    position: 'absolute',
    top: 44,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  peerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.glass,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
  },
  liveDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  peerTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  peerSub: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },
  badgesColumn: {
    gap: 6,
    alignItems: 'flex-end',
  },
  statsPill: {
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statsPillText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  remoteBadge: {
    backgroundColor: colors.danger,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  remoteBadgeText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: '700',
  },
  interruptedBadge: {
    backgroundColor: colors.warning,
  },
  interruptedBadgeText: {
    color: '#0B1020',
  },
  statsCard: {
    position: 'absolute',
    top: 102,
    right: 16,
    backgroundColor: colors.glass,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    minWidth: 215,
  },
  statsTitle: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 4,
  },
  statsLine: {
    color: colors.text,
    fontSize: 11,
    lineHeight: 17,
  },
  reconnectBanner: {
    position: 'absolute',
    top: 108,
    left: 16,
    right: 16,
    backgroundColor: colors.warningSoft,
    borderColor: colors.warning,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  reconnectText: {
    color: colors.warning,
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  retryBtn: {
    backgroundColor: colors.warning,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryText: {
    color: '#0B1020',
    fontSize: 12,
    fontWeight: '700',
  },
  errorBanner: {
    position: 'absolute',
    top: 158,
    left: 16,
    right: 16,
    backgroundColor: colors.dangerSoft,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
  },
  errorBannerText: {
    color: '#FCA5A5',
    fontSize: 12,
    fontWeight: '700',
  },
  pipContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: PIP_WIDTH,
    height: PIP_HEIGHT,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(96, 165, 250, 0.6)',
    backgroundColor: colors.surface,
    elevation: 10,
  },
  pipVideo: {
    flex: 1,
  },
  pipOff: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pipOffText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  pipLabelBadge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    backgroundColor: colors.overlayDark,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  pipLabelText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: '700',
  },
  controlsDock: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 22,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: colors.glass,
    paddingVertical: 13,
    paddingHorizontal: 8,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.border,
  },
  controlItem: {
    alignItems: 'center',
    gap: 5,
    minWidth: 54,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleWarn: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.warning,
  },
  endCircle: {
    backgroundColor: colors.danger,
    borderColor: colors.danger,
  },
  endIconRotate: {
    transform: [{ rotate: '135deg' }],
  },
  controlLabel: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '600',
  },
});
