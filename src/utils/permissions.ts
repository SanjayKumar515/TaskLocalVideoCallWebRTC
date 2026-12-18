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

  await P2PVideoCall.markPermissionsRequested().catch(() => {});
  let result: string = PermissionsAndroid.RESULTS.DENIED;
  try {
    result = await PermissionsAndroid.request(ACCESS_LOCAL_NETWORK_PERMISSION);
  } catch {
    result = PermissionsAndroid.RESULTS.DENIED;
  }
  const latest = await checkMediaPermissions();
  const localNetwork =
    latest.localNetwork || result === PermissionsAndroid.RESULTS.GRANTED;
  const neverAskAgain =
    !localNetwork &&
    (Boolean(latest.neverAskAgain) ||
      result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN);

  return {
    ...latest,
    localNetwork,
    allGranted: latest.camera && latest.microphone && localNetwork,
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
  const toRequest: Permission[] = [];
  if (!current.camera) {
    toRequest.push(PermissionsAndroid.PERMISSIONS.CAMERA);
  }
  if (!current.microphone) {
    toRequest.push(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
  }
  if (current.needsLocalNetworkPermission && !current.localNetwork) {
    toRequest.push(ACCESS_LOCAL_NETWORK_PERMISSION);
  }

  if (toRequest.length === 0) {
    return current;
  }

  await P2PVideoCall.markPermissionsRequested().catch(() => {});

  let results: Record<string, string> = {};
  try {
    results = await PermissionsAndroid.requestMultiple(toRequest);
  } catch {
    // Fallback to requesting individually if a platform/OEM rejects a combined request
    for (const perm of toRequest) {
      try {
        results[perm] = await PermissionsAndroid.request(perm);
      } catch {
        results[perm] = PermissionsAndroid.RESULTS.DENIED;
      }
    }
  }

  const latest = await checkMediaPermissions();

  const camera =
    latest.camera ||
    results[PermissionsAndroid.PERMISSIONS.CAMERA] ===
      PermissionsAndroid.RESULTS.GRANTED;
  const microphone =
    latest.microphone ||
    results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] ===
      PermissionsAndroid.RESULTS.GRANTED;
  const localNetwork =
    !current.needsLocalNetworkPermission ||
    latest.localNetwork ||
    results[ACCESS_LOCAL_NETWORK_PERMISSION] ===
      PermissionsAndroid.RESULTS.GRANTED;

  const neverAskAgain =
    !(camera && microphone && localNetwork) &&
    (Boolean(latest.neverAskAgain) ||
      (!camera &&
        results[PermissionsAndroid.PERMISSIONS.CAMERA] ===
          PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) ||
      (!microphone &&
        results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] ===
          PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) ||
      (!localNetwork &&
        results[ACCESS_LOCAL_NETWORK_PERMISSION] ===
          PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN));

  return {
    camera,
    microphone,
    localNetwork,
    needsLocalNetworkPermission: current.needsLocalNetworkPermission,
    allGranted: camera && microphone && localNetwork,
    neverAskAgain,
  };
}
