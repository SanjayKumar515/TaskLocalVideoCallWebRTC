export type AppMode = 'home' | 'host' | 'client';

export type ConnectionStatus =
  | 'idle'
  | 'listening'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'failed';

export type CallState =
  | 'idle'
  | 'outgoing'
  | 'incoming'
  | 'connecting'
  | 'active'
  | 'reconnecting'
  | 'ended'
  | 'rejected'
  | 'error';

export interface ServerState {
  running: boolean;
  port: number;
  roomId: string;
  ip: string;
  allIps: string[];
  nsdServiceName: string;
}

export interface DiscoveredHost {
  serviceName: string;
  hostName: string;
  ip: string;
  port: number;
  roomId: string;
}

export interface ConnectionEvent {
  status: ConnectionStatus;
  message: string;
  role?: 'none' | 'host' | 'client';
  peerName?: string;
  peerIp?: string;
  port?: number;
  roomId?: string;
}

export interface IncomingCallEvent {
  roomId: string;
  callerName: string;
  remoteIp: string;
}

export interface CallStateEvent {
  state: CallState;
  reason: string;
  roomId: string;
  peerName: string;
}

export interface LocalMediaState {
  micEnabled: boolean;
  cameraEnabled: boolean;
  isFrontCamera: boolean;
  speakerEnabled: boolean;
}

export interface RemoteMediaState {
  micEnabled: boolean;
  cameraEnabled: boolean;
  streamAvailable: boolean;
}

export interface AudioInterruptionState {
  interrupted: boolean;
  reason: string;
}

export interface NetworkInfo {
  isConnected: boolean;
  transportType: string;
  localIp: string;
  allIps: string[];
  deviceName?: string;
}

export interface PermissionStatus {
  camera: boolean;
  microphone: boolean;
  localNetwork: boolean;
  needsLocalNetworkPermission?: boolean;
  allGranted: boolean;
  neverAskAgain?: boolean;
}

export interface EventLogEntry {
  id: string;
  timestamp: string;
  category: 'server' | 'nsd' | 'connection' | 'call' | 'media' | 'lifecycle' | 'error';
  message: string;
}

export interface CallStats {
  rttMs: number;
  videoWidth: number;
  videoHeight: number;
  fps: number;
  packetsLost: number;
  bytesReceived: number;
  bytesSent: number;
  rxKbps: number;
  txKbps: number;
  localCandidateIp: string;
  remoteCandidateIp: string;
}

export interface RecentHost {
  ip: string;
  port: number;
  roomId: string;
  hostName: string;
}
