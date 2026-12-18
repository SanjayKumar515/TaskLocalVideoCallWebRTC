import { NativeModules, Platform } from 'react-native';

describe('P2PVideoCallBridge', () => {
  const originalOs = Platform.OS;

  beforeEach(() => {
    Platform.OS = 'android';
  });

  afterEach(() => {
    Platform.OS = originalOs;
    jest.resetModules();
    delete (NativeModules as Record<string, unknown>).P2PVideoCall;
  });

  it('forwards native method calls with expected defaults', async () => {
    const mockModule = {
      startLocalServer: jest.fn().mockResolvedValue({
        port: 8888,
        roomId: 'ABC123',
        ip: '192.168.1.10',
        allIps: ['192.168.1.10'],
      }),
      stopLocalServer: jest.fn().mockResolvedValue(true),
      connectToHost: jest.fn().mockResolvedValue(true),
      startVideoCall: jest.fn().mockResolvedValue(true),
      acceptCall: jest.fn().mockResolvedValue(true),
      rejectCall: jest.fn().mockResolvedValue(true),
      switchCamera: jest.fn().mockResolvedValue(false),
      toggleMicrophone: jest.fn().mockResolvedValue(false),
      toggleCamera: jest.fn().mockResolvedValue(false),
      endCall: jest.fn().mockResolvedValue(true),
      getCallStats: jest.fn().mockResolvedValue({ rttMs: 5, videoWidth: 1280, videoHeight: 720 }),
      copyToClipboard: jest.fn().mockResolvedValue(true),
      checkPermissions: jest.fn().mockResolvedValue({
        camera: true,
        microphone: true,
        localNetwork: true,
        needsLocalNetworkPermission: false,
        allGranted: true,
        neverAskAgain: false,
      }),
      markPermissionsRequested: jest.fn().mockResolvedValue(true),
      addListener: jest.fn(),
      removeListeners: jest.fn(),
    };

    (NativeModules as Record<string, unknown>).P2PVideoCall = mockModule;
    const { P2PVideoCall, DEFAULT_SIGNALING_PORT } = require('../src/native/P2PVideoCallBridge');

    await P2PVideoCall.startLocalServer();
    expect(mockModule.startLocalServer).toHaveBeenCalledWith(DEFAULT_SIGNALING_PORT);

    await P2PVideoCall.connectToHost('192.168.1.10', 8888);
    expect(mockModule.connectToHost).toHaveBeenCalledWith('192.168.1.10', 8888, '');

    await P2PVideoCall.startVideoCall();
    await P2PVideoCall.acceptCall();
    await P2PVideoCall.rejectCall();
    await P2PVideoCall.switchCamera();
    await P2PVideoCall.toggleMicrophone();
    await P2PVideoCall.toggleCamera();
    await P2PVideoCall.getCallStats();
    await P2PVideoCall.copyToClipboard('ABC123');
    await P2PVideoCall.endCall();
    await P2PVideoCall.stopLocalServer();

    expect(mockModule.startVideoCall).toHaveBeenCalledTimes(1);
    expect(mockModule.acceptCall).toHaveBeenCalledTimes(1);
    expect(mockModule.rejectCall).toHaveBeenCalledTimes(1);
    expect(mockModule.switchCamera).toHaveBeenCalledTimes(1);
    expect(mockModule.toggleMicrophone).toHaveBeenCalledTimes(1);
    expect(mockModule.toggleCamera).toHaveBeenCalledTimes(1);
    expect(mockModule.getCallStats).toHaveBeenCalledTimes(1);
    expect(mockModule.copyToClipboard).toHaveBeenCalledWith('ABC123');
    expect(mockModule.endCall).toHaveBeenCalledTimes(1);
    expect(mockModule.stopLocalServer).toHaveBeenCalledTimes(1);
  });
});
