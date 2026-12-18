import { Permission, PermissionsAndroid, Platform } from 'react-native';
import { P2PVideoCall } from '../native/P2PVideoCallBridge';
import type { PermissionStatus } from '../types/p2p';

const ACCESS_LOCAL_NETWORK_PERMISSION =
  'android.permission.ACCESS_LOCAL_NETWORK' as Permission;

export async function checkMediaPermissions(): Promise<PermissionStatus> {
  if (Platform.OS !== 'android') {
    return {
      camera: false,
      microphone: false,
      localNetwork: false,
      needsLocalNetworkPermission: false,
      allGranted: false,
    };
  }
  try {
    return await P2PVideoCall.checkPermissions();
  } catch {
    return {
      camera: false,
      microphone: false,
      localNetwork: true,
      needsLocalNetworkPermission: false,
      allGranted: false,
    };
  }
}

export async function requestLocalNetworkPermission(): Promise<PermissionStatus> {
  const current = await checkMediaPermissions();
  if (!current.needsLocalNetworkPermission || current.localNetwork) {
    return current;
  }

  const result = await PermissionsAndroid.request(ACCESS_LOCAL_NETWORK_PERMISSION);
  const localNetwork = result === PermissionsAndroid.RESULTS.GRANTED;
  const neverAskAgain = result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN;

  return {
    ...current,
    localNetwork,
    allGranted: current.camera && current.microphone && localNetwork,
    neverAskAgain,
  };
}

export async function requestMediaPermissions(): Promise<PermissionStatus> {
  if (Platform.OS !== 'android') {
    return {
      camera: false,
      microphone: false,
      localNetwork: false,
      needsLocalNetworkPermission: false,
      allGranted: false,
    };
  }

  const current = await checkMediaPermissions();
  const toRequest: Permission[] = [
    PermissionsAndroid.PERMISSIONS.CAMERA,
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  ];
  if (current.needsLocalNetworkPermission) {
    toRequest.push(ACCESS_LOCAL_NETWORK_PERMISSION);
  }

  const results = await PermissionsAndroid.requestMultiple(toRequest);

  const cameraResult = results[PermissionsAndroid.PERMISSIONS.CAMERA];
  const micResult = results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
  const localNetResult = current.needsLocalNetworkPermission
    ? results[ACCESS_LOCAL_NETWORK_PERMISSION]
    : PermissionsAndroid.RESULTS.GRANTED;

  const camera = cameraResult === PermissionsAndroid.RESULTS.GRANTED;
  const microphone = micResult === PermissionsAndroid.RESULTS.GRANTED;
  const localNetwork = localNetResult === PermissionsAndroid.RESULTS.GRANTED;
  const neverAskAgain =
    cameraResult === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ||
    micResult === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ||
    localNetResult === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN;

  return {
    camera,
    microphone,
    localNetwork,
    needsLocalNetworkPermission: current.needsLocalNetworkPermission,
    allGranted: camera && microphone && localNetwork,
    neverAskAgain,
  };
}
