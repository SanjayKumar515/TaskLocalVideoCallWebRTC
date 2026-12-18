import { EmitterSubscription, NativeEventEmitter, NativeModules, Platform } from 'react-native';
import type {
  AudioInterruptionState,
  CallStateEvent,
  CallStats,
  ConnectionEvent,
  DiscoveredHost,
  IncomingCallEvent,
  LocalMediaState,
  NetworkInfo,
  PermissionStatus,
  ServerState,
} from '../types/p2p';

export const DEFAULT_SIGNALING_PORT = 8888;

interface NativeP2PVideoCallModule {
  startLocalServer(port: number): Promise<Omit<ServerState, 'nsdServiceName'> & { running?: boolean }>;
  stopLocalServer(): Promise<boolean>;
  startDiscovery(): Promise<boolean>;
  stopDiscovery(): Promise<boolean>;
  connectToHost(ip: string, port: number, roomId: string): Promise<boolean>;
  disconnectFromHost(): Promise<boolean>;
  reconnectToHost(): Promise<boolean>;
  startLocalPreview(): Promise<boolean>;
  stopLocalPreview(): Promise<boolean>;
  startVideoCall(): Promise<boolean>;
  acceptCall(): Promise<boolean>;
  rejectCall(): Promise<boolean>;
  endCall(): Promise<boolean>;
  switchCamera(): Promise<boolean>;
  toggleMicrophone(): Promise<boolean>;
  toggleCamera(): Promise<boolean>;
  toggleSpeaker(): Promise<boolean>;
  getCallStats(): Promise<Partial<CallStats>>;
  copyToClipboard(text: string): Promise<boolean>;
  handleAppStateChange(state: string): Promise<boolean>;
  setKeepScreenOn(enabled: boolean): Promise<boolean>;
  getLocalNetworkInfo(): Promise<NetworkInfo>;
  checkPermissions(): Promise<PermissionStatus>;
  markPermissionsRequested(): Promise<boolean>;
  openAppSettings(): Promise<boolean>;
  cleanup(): Promise<boolean>;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

const NativeModule: NativeP2PVideoCallModule | undefined = NativeModules.P2PVideoCall;

function getModule(): NativeP2PVideoCallModule {
  if (Platform.OS !== 'android') {
    throw new Error('P2PVideoCall is supported on Android only.');
  }
  if (!NativeModule) {
    throw new Error('Native module P2PVideoCall is not linked.');
  }
  return NativeModule;
}

const eventEmitter =
  Platform.OS === 'android' && NativeModule
    ? new NativeEventEmitter(NativeModule)
    : null;

export interface P2PEventHandlers {
  onServerStateChanged?: (data: ServerState) => void;
  onHostDiscovered?: (data: DiscoveredHost) => void;
  onHostLost?: (data: { serviceName: string }) => void;
  onDiscoveryStateChanged?: (data: { isDiscovering: boolean }) => void;
  onConnectionStateChanged?: (data: ConnectionEvent) => void;
  onIncomingCall?: (data: IncomingCallEvent) => void;
  onCallStateChanged?: (data: CallStateEvent) => void;
  onLocalMediaStateChanged?: (data: LocalMediaState) => void;
  onRemoteMediaStateChanged?: (data: { micEnabled: boolean; cameraEnabled: boolean }) => void;
  onRemoteStreamChanged?: (data: { available: boolean }) => void;
  onAudioInterruption?: (data: AudioInterruptionState) => void;
  onNetworkChanged?: (data: NetworkInfo) => void;
  onError?: (data: { code: string; message: string }) => void;
}

export const P2PVideoCall = {
  async startLocalServer(port: number = DEFAULT_SIGNALING_PORT) {
    return getModule().startLocalServer(port);
  },
  async stopLocalServer() {
    return getModule().stopLocalServer();
  },
  async startDiscovery() {
    return getModule().startDiscovery();
  },
  async stopDiscovery() {
    return getModule().stopDiscovery();
  },
  async connectToHost(ip: string, port: number = DEFAULT_SIGNALING_PORT, roomId: string = '') {
    return getModule().connectToHost(ip, port, roomId);
  },
  async disconnectFromHost() {
    return getModule().disconnectFromHost();
  },
  async reconnectToHost() {
    return getModule().reconnectToHost();
  },
  async startLocalPreview() {
    return getModule().startLocalPreview();
  },
  async stopLocalPreview() {
    return getModule().stopLocalPreview();
  },
  async startVideoCall() {
    return getModule().startVideoCall();
  },
  async acceptCall() {
    return getModule().acceptCall();
  },
  async rejectCall() {
    return getModule().rejectCall();
  },
  async endCall() {
    return getModule().endCall();
  },
  async switchCamera() {
    return getModule().switchCamera();
  },
  async toggleMicrophone() {
    return getModule().toggleMicrophone();
  },
  async toggleCamera() {
    return getModule().toggleCamera();
  },
  async toggleSpeaker() {
    return getModule().toggleSpeaker();
  },
  async getCallStats() {
    return getModule().getCallStats();
  },
  async copyToClipboard(text: string) {
    return getModule().copyToClipboard(text);
  },
  async handleAppStateChange(state: string) {
    return getModule().handleAppStateChange(state);
  },
  async setKeepScreenOn(enabled: boolean) {
    return getModule().setKeepScreenOn(enabled);
  },
  async getLocalNetworkInfo() {
    return getModule().getLocalNetworkInfo();
  },
  async checkPermissions() {
    return getModule().checkPermissions();
  },
  async markPermissionsRequested() {
    return getModule().markPermissionsRequested();
  },
  async openAppSettings() {
    return getModule().openAppSettings();
  },
  async cleanup() {
    return getModule().cleanup();
  },
  subscribe(handlers: P2PEventHandlers): () => void {
    if (!eventEmitter) {
      return () => {};
    }
    const subscriptions: EmitterSubscription[] = [];
    const bind = <K extends keyof P2PEventHandlers>(
      eventName: K,
      cb: P2PEventHandlers[K],
    ) => {
      if (cb) {
        subscriptions.push(eventEmitter.addListener(eventName, cb as (data: unknown) => void));
      }
    };

    bind('onServerStateChanged', handlers.onServerStateChanged);
    bind('onHostDiscovered', handlers.onHostDiscovered);
    bind('onHostLost', handlers.onHostLost);
    bind('onDiscoveryStateChanged', handlers.onDiscoveryStateChanged);
    bind('onConnectionStateChanged', handlers.onConnectionStateChanged);
    bind('onIncomingCall', handlers.onIncomingCall);
    bind('onCallStateChanged', handlers.onCallStateChanged);
    bind('onLocalMediaStateChanged', handlers.onLocalMediaStateChanged);
    bind('onRemoteMediaStateChanged', handlers.onRemoteMediaStateChanged);
    bind('onRemoteStreamChanged', handlers.onRemoteStreamChanged);
    bind('onAudioInterruption', handlers.onAudioInterruption);
    bind('onNetworkChanged', handlers.onNetworkChanged);
    bind('onError', handlers.onError);

    return () => {
      subscriptions.forEach(sub => sub.remove());
    };
  },
};
