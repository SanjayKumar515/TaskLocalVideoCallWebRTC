import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus, Platform, Vibration } from 'react-native';
import { DEFAULT_SIGNALING_PORT, P2PVideoCall } from '../native/P2PVideoCallBridge';
import type {
  AppMode,
  AudioInterruptionState,
  CallState,
  CallStats,
  ConnectionStatus,
  DiscoveredHost,
  EventLogEntry,
  IncomingCallEvent,
  LocalMediaState,
  NetworkInfo,
  PermissionStatus,
  RecentHost,
  RemoteMediaState,
  ServerState,
} from '../types/p2p';
import {
  checkMediaPermissions,
  requestLocalNetworkPermission,
  requestMediaPermissions,
} from '../utils/permissions';

const INITIAL_SERVER_STATE: ServerState = {
  running: false,
  port: DEFAULT_SIGNALING_PORT,
  roomId: '',
  ip: '',
  allIps: [],
  nsdServiceName: '',
};

const INITIAL_LOCAL_MEDIA: LocalMediaState = {
  micEnabled: true,
  cameraEnabled: true,
  isFrontCamera: true,
  speakerEnabled: true,
};

const INITIAL_REMOTE_MEDIA: RemoteMediaState = {
  micEnabled: true,
  cameraEnabled: true,
  streamAvailable: false,
};

const INITIAL_STATS: CallStats = {
  rttMs: -1,
  videoWidth: 0,
  videoHeight: 0,
  fps: 0,
  packetsLost: 0,
  bytesReceived: 0,
  bytesSent: 0,
  rxKbps: 0,
  txKbps: 0,
  localCandidateIp: '',
  remoteCandidateIp: '',
};

export function useP2PCall() {
  const [mode, setMode] = useState<AppMode>('home');
  const [serverState, setServerState] = useState<ServerState>(INITIAL_SERVER_STATE);
  const [discoveredHosts, setDiscoveredHosts] = useState<DiscoveredHost[]>([]);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [recentHost, setRecentHost] = useState<RecentHost | null>(null);

  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('idle');
  const [connectionMessage, setConnectionMessage] = useState('Not connected');
  const [peerName, setPeerName] = useState('');
  const [peerIp, setPeerIp] = useState('');
  const [joinedRoomId, setJoinedRoomId] = useState('');

  const [callState, setCallState] = useState<CallState>('idle');
  const [callStatusReason, setCallStatusReason] = useState('');
  const [incomingCall, setIncomingCall] = useState<IncomingCallEvent | null>(null);
  const [callDurationSec, setCallDurationSec] = useState(0);
  const [callStats, setCallStats] = useState<CallStats>(INITIAL_STATS);

  const [localPreviewActive, setLocalPreviewActive] = useState(false);
  const [localMedia, setLocalMedia] = useState<LocalMediaState>(INITIAL_LOCAL_MEDIA);
  const [remoteMedia, setRemoteMedia] = useState<RemoteMediaState>(INITIAL_REMOTE_MEDIA);
  const [audioInterruption, setAudioInterruption] = useState<AudioInterruptionState>({
    interrupted: false,
    reason: '',
  });

  const [networkInfo, setNetworkInfo] = useState<NetworkInfo>({
    isConnected: false,
    transportType: 'Checking...',
    localIp: '',
    allIps: [],
  });

  const [permissions, setPermissions] = useState<PermissionStatus>({
    camera: false,
    microphone: false,
    localNetwork: true,
    needsLocalNetworkPermission: false,
    allGranted: false,
    neverAskAgain: false,
  });

  const [lastError, setLastError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [logs, setLogs] = useState<EventLogEntry[]>([]);
  const logCounterRef = useRef(0);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevStatsBytesRef = useRef<{ rx: number; tx: number; ts: number } | null>(null);
  const permissionErrorActiveRef = useRef(false);
  const modeRef = useRef<AppMode>(mode);
  modeRef.current = mode;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  }, []);

  const appendLog = useCallback(
    (category: EventLogEntry['category'], message: string) => {
      logCounterRef.current += 1;
      const now = new Date();
      const timestamp = now.toTimeString().slice(0, 8);
      const entry: EventLogEntry = {
        id: `${Date.now()}-${logCounterRef.current}`,
        timestamp,
        category,
        message,
      };
      setLogs(prev => [entry, ...prev].slice(0, 80));
    },
    [],
  );

  const refreshPermissions = useCallback(async () => {
    const status = await checkMediaPermissions();
    setPermissions(prev => ({
      ...status,
      neverAskAgain: status.allGranted
        ? false
        : Boolean(status.neverAskAgain || prev.neverAskAgain),
    }));
    if (status.allGranted && permissionErrorActiveRef.current) {
      permissionErrorActiveRef.current = false;
      setLastError(null);
    }
    return status;
  }, []);

  const ensureLocalNetworkPermission = useCallback(async (): Promise<boolean> => {
    const current = await refreshPermissions();
    if (!current.needsLocalNetworkPermission || current.localNetwork) {
      return true;
    }
    const updated = await requestLocalNetworkPermission();
    setPermissions(updated);
    if (!updated.localNetwork) {
      const msg = updated.neverAskAgain
        ? 'Local Network permission permanently denied. Enable in Android App Settings.'
        : 'Local Network permission is required to host, discover, or join LAN calls.';
      permissionErrorActiveRef.current = true;
      setLastError(msg);
      appendLog('error', msg);
      return false;
    }
    permissionErrorActiveRef.current = false;
    appendLog('lifecycle', 'Local Network permission granted');
    setLastError(null);
    return true;
  }, [appendLog, refreshPermissions]);

  const ensurePermissions = useCallback(async (): Promise<boolean> => {
    const current = await refreshPermissions();
    if (current.allGranted) {
      permissionErrorActiveRef.current = false;
      return true;
    }
    const requested = await requestMediaPermissions();
    setPermissions(requested);
    if (!requested.allGranted) {
      const msg = requested.neverAskAgain
        ? 'Required permission permanently denied. Enable Camera, Microphone, and Local Network in Settings.'
        : 'Camera, Microphone, and Local Network permissions are required for video calls.';
      permissionErrorActiveRef.current = true;
      setLastError(msg);
      appendLog('error', msg);
      return false;
    }
    permissionErrorActiveRef.current = false;
    appendLog('lifecycle', 'Camera, microphone & local network permissions granted');
    setLastError(null);
    return true;
  }, [appendLog, refreshPermissions]);

  const refreshNetworkInfo = useCallback(async () => {
    try {
      const info = await P2PVideoCall.getLocalNetworkInfo();
      setNetworkInfo(info);
    } catch {
      // Ignore if non-Android test environment
    }
  }, []);

  // Subscribe once to native events and clean up on unmount
  useEffect(() => {
    refreshPermissions();
    refreshNetworkInfo();

    const unsubscribe = P2PVideoCall.subscribe({
      onServerStateChanged: data => {
        setServerState(prev => ({
          ...prev,
          ...data,
          nsdServiceName: data.nsdServiceName || prev.nsdServiceName,
        }));
        if (data.running) {
          appendLog(
            'server',
            `Server running on ${data.ip || 'LAN'}:${data.port} (Room ${data.roomId})`,
          );
        } else {
          appendLog('server', 'Local server stopped');
        }
      },
      onHostDiscovered: host => {
        setDiscoveredHosts(prev => {
          const filtered = prev.filter(h => h.serviceName !== host.serviceName);
          return [host, ...filtered];
        });
        appendLog('nsd', `Discovered ${host.hostName} (${host.ip}:${host.port}) [${host.roomId}]`);
      },
      onHostLost: ({ serviceName }) => {
        setDiscoveredHosts(prev => prev.filter(h => h.serviceName !== serviceName));
        appendLog('nsd', `Host lost: ${serviceName}`);
      },
      onDiscoveryStateChanged: ({ isDiscovering: active }) => {
        setIsDiscovering(active);
      },
      onConnectionStateChanged: evt => {
        setConnectionStatus(evt.status);
        setConnectionMessage(evt.message);
        if (evt.peerName) setPeerName(evt.peerName);
        if (evt.peerIp) setPeerIp(evt.peerIp);
        if (evt.roomId) setJoinedRoomId(evt.roomId);
        if (evt.status === 'connected' && evt.peerIp && evt.port && modeRef.current === 'client') {
          setRecentHost({
            ip: evt.peerIp,
            port: evt.port,
            roomId: evt.roomId || '',
            hostName: evt.peerName || 'Host',
          });
        }
        if (evt.status === 'failed') {
          setLastError(evt.message);
        } else if (evt.status === 'connected') {
          setLastError(null);
        }
        appendLog('connection', `[${evt.status}] ${evt.message}`);
      },
      onIncomingCall: payload => {
        setIncomingCall(payload);
        appendLog('call', `Incoming call from ${payload.callerName} (${payload.remoteIp})`);
      },
      onCallStateChanged: evt => {
        setCallState(evt.state);
        setCallStatusReason(evt.reason);
        if (evt.state !== 'incoming') {
          setIncomingCall(null);
        }
        if (evt.state === 'ended' || evt.state === 'idle') {
          setRemoteMedia(INITIAL_REMOTE_MEDIA);
          setAudioInterruption({ interrupted: false, reason: '' });
          setLocalPreviewActive(false);
          setCallStats(INITIAL_STATS);
          prevStatsBytesRef.current = null;
        } else if (evt.state === 'rejected') {
          setRemoteMedia(INITIAL_REMOTE_MEDIA);
          setAudioInterruption({ interrupted: false, reason: '' });
          setCallStats(INITIAL_STATS);
          prevStatsBytesRef.current = null;
          if (modeRef.current === 'client') {
            setLocalPreviewActive(false);
          }
        }
        appendLog('call', `Call -> ${evt.state}: ${evt.reason}`);
      },
      onLocalMediaStateChanged: state => {
        setLocalMedia(state);
      },
      onRemoteMediaStateChanged: state => {
        setRemoteMedia(prev => ({
          ...prev,
          micEnabled: state.micEnabled,
          cameraEnabled: state.cameraEnabled,
        }));
      },
      onRemoteStreamChanged: ({ available }) => {
        setRemoteMedia(prev => ({ ...prev, streamAvailable: available }));
        appendLog('media', available ? 'Remote video track attached' : 'Remote video track cleared');
      },
      onAudioInterruption: evt => {
        setAudioInterruption(evt);
        appendLog('lifecycle', `Audio focus: ${evt.reason}`);
      },
      onNetworkChanged: info => {
        setNetworkInfo(prev => ({ ...prev, ...info }));
        appendLog(
          'lifecycle',
          `Network: ${info.transportType} (${info.localIp || 'no local IP'})`,
        );
      },
      onError: err => {
        setLastError(err.message);
        appendLog('error', `[${err.code}] ${err.message}`);
      },
    });

    return () => {
      unsubscribe();
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, [appendLog, refreshNetworkInfo, refreshPermissions]);

  // Handle AppState background / foreground transitions & permission re-check
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      appendLog('lifecycle', `AppState -> ${nextState}`);
      P2PVideoCall.handleAppStateChange(nextState).catch(() => {});
      if (nextState === 'active') {
        refreshPermissions();
        refreshNetworkInfo();
      }
    });
    return () => subscription.remove();
  }, [appendLog, refreshNetworkInfo, refreshPermissions]);

  // Incoming call vibration feedback
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    if (callState === 'incoming' && incomingCall) {
      Vibration.vibrate([0, 500, 700], true);
      return () => {
        Vibration.cancel();
      };
    }
    Vibration.cancel();
    return undefined;
  }, [callState, incomingCall]);

  // Keep screen awake during active/pending call states
  useEffect(() => {
    const keepAwake =
      callState === 'outgoing' ||
      callState === 'incoming' ||
      callState === 'connecting' ||
      callState === 'active' ||
      callState === 'reconnecting';
    P2PVideoCall.setKeepScreenOn(keepAwake).catch(() => {});
  }, [callState]);

  // Call duration timer & live WebRTC stats polling
  useEffect(() => {
    if (callState !== 'active') {
      if (callState === 'idle' || callState === 'ended' || callState === 'rejected') {
        setCallDurationSec(0);
      }
      return;
    }
    const timerInterval = setInterval(() => {
      setCallDurationSec(prev => prev + 1);
    }, 1000);

    const statsInterval = setInterval(async () => {
      try {
        const raw = await P2PVideoCall.getCallStats();
        if (!raw || typeof raw.bytesReceived !== 'number') return;
        const now = Date.now();
        const prev = prevStatsBytesRef.current;
        let rxKbps = 0;
        let txKbps = 0;
        const rx = raw.bytesReceived ?? 0;
        const tx = raw.bytesSent ?? 0;
        if (prev && now > prev.ts) {
          const dtSec = (now - prev.ts) / 1000;
          rxKbps = Math.max(0, Math.round(((rx - prev.rx) * 8) / dtSec / 1000));
          txKbps = Math.max(0, Math.round(((tx - prev.tx) * 8) / dtSec / 1000));
        }
        prevStatsBytesRef.current = { rx, tx, ts: now };
        setCallStats({
          rttMs: raw.rttMs ?? -1,
          videoWidth: raw.videoWidth ?? 0,
          videoHeight: raw.videoHeight ?? 0,
          fps: raw.fps ?? 0,
          packetsLost: raw.packetsLost ?? 0,
          bytesReceived: rx,
          bytesSent: tx,
          rxKbps,
          txKbps,
          localCandidateIp: raw.localCandidateIp ?? '',
          remoteCandidateIp: raw.remoteCandidateIp ?? '',
        });
      } catch {
        // Ignore transient stats errors
      }
    }, 2000);

    return () => {
      clearInterval(timerInterval);
      clearInterval(statsInterval);
    };
  }, [callState]);

  // Actions
  const selectMode = useCallback(
    async (nextMode: AppMode) => {
      permissionErrorActiveRef.current = false;
      setLastError(null);
      setMode(nextMode);
      if (nextMode === 'host' || nextMode === 'client') {
        await ensurePermissions();
      }
      if (nextMode === 'client') {
        const latest = await refreshPermissions();
        if (latest.needsLocalNetworkPermission && !latest.localNetwork) return;
        setDiscoveredHosts([]);
        P2PVideoCall.startDiscovery().catch(() => {});
      }
    },
    [ensurePermissions, refreshPermissions],
  );

  const startServer = useCallback(
    async (port: number = DEFAULT_SIGNALING_PORT) => {
      permissionErrorActiveRef.current = false;
      setLastError(null);
      await ensurePermissions();
      const latest = await refreshPermissions();
      if (latest.needsLocalNetworkPermission && !latest.localNetwork) {
        return;
      }
      try {
        await P2PVideoCall.startLocalServer(port);
        showToast(`Local server started on :${port}`);
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Failed to start local server';
        setLastError(msg);
      }
    },
    [ensurePermissions, refreshPermissions, showToast],
  );

  const stopServer = useCallback(async () => {
    await P2PVideoCall.stopLocalServer();
    setLocalPreviewActive(false);
    setRemoteMedia(INITIAL_REMOTE_MEDIA);
    setIncomingCall(null);
    setCallStatusReason('');
    setPeerName('');
    setPeerIp('');
    setJoinedRoomId('');
    setConnectionStatus('idle');
    setConnectionMessage('Server stopped');
  }, []);

  const startDiscovery = useCallback(async () => {
    const ok = await ensureLocalNetworkPermission();
    if (!ok) return;
    setDiscoveredHosts([]);
    setLastError(null);
    await P2PVideoCall.startDiscovery();
  }, [ensureLocalNetworkPermission]);

  const stopDiscovery = useCallback(async () => {
    await P2PVideoCall.stopDiscovery();
  }, []);

  const connectToHost = useCallback(
    async (ip: string, port: number = DEFAULT_SIGNALING_PORT, roomId: string = '') => {
      setLastError(null);
      const ok = await ensureLocalNetworkPermission();
      if (!ok) return;
      await P2PVideoCall.connectToHost(ip, port, roomId);
    },
    [ensureLocalNetworkPermission],
  );

  const disconnectFromHost = useCallback(async () => {
    await P2PVideoCall.disconnectFromHost();
    setLocalPreviewActive(false);
    setPeerName('');
    setPeerIp('');
    setJoinedRoomId('');
    setConnectionStatus('idle');
    setConnectionMessage('Disconnected');
  }, []);

  const reconnectToHost = useCallback(async () => {
    setLastError(null);
    const permOk = await ensureLocalNetworkPermission();
    if (!permOk) return;
    const ok = await P2PVideoCall.reconnectToHost();
    if (!ok) {
      setLastError('No previous host details to reconnect.');
    } else {
      showToast('Reconnecting to Host...');
    }
  }, [ensureLocalNetworkPermission, showToast]);

  const startLocalPreview = useCallback(async () => {
    const granted = await ensurePermissions();
    if (!granted) return false;
    try {
      await P2PVideoCall.startLocalPreview();
      setLocalPreviewActive(true);
      return true;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Unable to start camera preview';
      setLastError(msg);
      return false;
    }
  }, [ensurePermissions]);

  const stopLocalPreview = useCallback(async () => {
    await P2PVideoCall.stopLocalPreview();
    setLocalPreviewActive(false);
  }, []);

  const startVideoCall = useCallback(async () => {
    const granted = await ensurePermissions();
    if (!granted) return;
    setLastError(null);
    await P2PVideoCall.stopDiscovery().catch(() => {});
    try {
      setLocalPreviewActive(true);
      await P2PVideoCall.startVideoCall();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to initiate video call';
      setLastError(msg);
    }
  }, [ensurePermissions]);

  const acceptCall = useCallback(async () => {
    const granted = await ensurePermissions();
    if (!granted) {
      return;
    }
    setLastError(null);
    try {
      setLocalPreviewActive(true);
      await P2PVideoCall.acceptCall();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to accept call';
      setLastError(msg);
    }
  }, [ensurePermissions]);

  const rejectCall = useCallback(async () => {
    await P2PVideoCall.rejectCall();
    setIncomingCall(null);
  }, []);

  const endCall = useCallback(async () => {
    await P2PVideoCall.endCall();
    setLocalPreviewActive(false);
  }, []);

  const switchCamera = useCallback(async () => {
    const isFront = await P2PVideoCall.switchCamera();
    showToast(isFront ? 'Switched to Front Camera' : 'Switched to Rear Camera');
  }, [showToast]);

  const toggleMicrophone = useCallback(async () => {
    const enabled = await P2PVideoCall.toggleMicrophone();
    showToast(enabled ? 'Microphone unmuted' : 'Microphone muted');
  }, [showToast]);

  const toggleCamera = useCallback(async () => {
    const enabled = await P2PVideoCall.toggleCamera();
    showToast(enabled ? 'Camera enabled' : 'Camera disabled');
  }, [showToast]);

  const toggleSpeaker = useCallback(async () => {
    const enabled = await P2PVideoCall.toggleSpeaker();
    showToast(enabled ? 'Speakerphone on' : 'Earpiece audio');
  }, [showToast]);

  const copyText = useCallback(
    async (text: string, label: string = 'Copied') => {
      try {
        await P2PVideoCall.copyToClipboard(text);
        showToast(`${label}: ${text}`);
      } catch {
        showToast('Clipboard unavailable');
      }
    },
    [showToast],
  );

  const openAppSettings = useCallback(async () => {
    await P2PVideoCall.openAppSettings();
  }, []);

  const leaveRole = useCallback(async () => {
    if (mode === 'host') {
      await stopServer();
    } else if (mode === 'client') {
      await stopDiscovery();
      await disconnectFromHost();
    }
    setCallState('idle');
    setLastError(null);
    setMode('home');
  }, [disconnectFromHost, mode, stopDiscovery, stopServer]);

  const isInCallScreen =
    callState === 'outgoing' ||
    callState === 'connecting' ||
    callState === 'active' ||
    callState === 'reconnecting';

  return {
    mode,
    selectMode,
    leaveRole,
    serverState,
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
    incomingCall,
    callDurationSec,
    callStats,
    isInCallScreen,
    localPreviewActive,
    localMedia,
    remoteMedia,
    audioInterruption,
    networkInfo,
    permissions,
    lastError,
    toastMessage,
    logs,
    clearLogs: () => setLogs([]),
    ensurePermissions,
    openAppSettings,
    refreshNetworkInfo,
    copyText,
    startServer,
    stopServer,
    startDiscovery,
    stopDiscovery,
    connectToHost,
    disconnectFromHost,
    reconnectToHost,
    startLocalPreview,
    stopLocalPreview,
    startVideoCall,
    acceptCall,
    rejectCall,
    endCall,
    switchCamera,
    toggleMicrophone,
    toggleCamera,
    toggleSpeaker,
  };
}
