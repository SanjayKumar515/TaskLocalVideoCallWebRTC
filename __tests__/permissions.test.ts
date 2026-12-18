import { NativeModules, PermissionsAndroid, Platform } from 'react-native';

describe('permissions utilities', () => {
  const originalOs = Platform.OS;

  beforeEach(() => {
    Platform.OS = 'android';
  });

  afterEach(() => {
    Platform.OS = originalOs;
    jest.restoreAllMocks();
    jest.resetModules();
    delete (NativeModules as Record<string, unknown>).P2PVideoCall;
  });

  it('requests only missing permissions and merges native checkPermissions result', async () => {
    const mockModule = {
      checkPermissions: jest
        .fn()
        .mockResolvedValueOnce({
          camera: true,
          microphone: false,
          localNetwork: true,
          needsLocalNetworkPermission: false,
          allGranted: false,
          neverAskAgain: false,
        })
        .mockResolvedValueOnce({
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
    const reqMultSpy = jest
      .spyOn(PermissionsAndroid, 'requestMultiple')
      .mockResolvedValue({
        [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO]:
          PermissionsAndroid.RESULTS.GRANTED,
      } as unknown as Awaited<
        ReturnType<typeof PermissionsAndroid.requestMultiple>
      >);

    const { requestMediaPermissions } = require('../src/utils/permissions');
    const result = await requestMediaPermissions();

    expect(mockModule.markPermissionsRequested).toHaveBeenCalledTimes(1);
    expect(reqMultSpy).toHaveBeenCalledWith([
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
    ]);
    expect(result.allGranted).toBe(true);
    expect(result.neverAskAgain).toBe(false);
  });

  it('reports neverAskAgain when user permanently denies a required permission', async () => {
    const mockModule = {
      checkPermissions: jest.fn().mockResolvedValue({
        camera: false,
        microphone: false,
        localNetwork: true,
        needsLocalNetworkPermission: false,
        allGranted: false,
        neverAskAgain: false,
      }),
      markPermissionsRequested: jest.fn().mockResolvedValue(true),
      addListener: jest.fn(),
      removeListeners: jest.fn(),
    };

    (NativeModules as Record<string, unknown>).P2PVideoCall = mockModule;
    jest.spyOn(PermissionsAndroid, 'requestMultiple').mockResolvedValue({
      [PermissionsAndroid.PERMISSIONS.CAMERA]:
        PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
      [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO]:
        PermissionsAndroid.RESULTS.GRANTED,
    } as unknown as Awaited<
      ReturnType<typeof PermissionsAndroid.requestMultiple>
    >);

    const { requestMediaPermissions } = require('../src/utils/permissions');
    const result = await requestMediaPermissions();

    expect(result.camera).toBe(false);
    expect(result.microphone).toBe(true);
    expect(result.allGranted).toBe(false);
    expect(result.neverAskAgain).toBe(true);
  });
});
