import React, { useState } from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { DiagnosticsModal } from './src/components/DiagnosticsModal';
import { IncomingCallModal } from './src/components/IncomingCallModal';
import { PermissionBanner } from './src/components/PermissionBanner';
import { StatusHeader } from './src/components/StatusHeader';
import { ToastBanner } from './src/components/ToastBanner';
import { useP2PCall } from './src/hooks/useP2PCall';
import { ActiveCallScreen } from './src/screens/ActiveCallScreen';
import { ClientScreen } from './src/screens/ClientScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { HostScreen } from './src/screens/HostScreen';
import { colors } from './src/theme/colors';

function App() {
  const p2p = useP2PCall();
  const [logsVisible, setLogsVisible] = useState(false);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      {p2p.isInCallScreen ? (
        <ActiveCallScreen
          mode={p2p.mode}
          peerName={p2p.peerName}
          joinedRoomId={p2p.joinedRoomId || p2p.serverState.roomId}
          callState={p2p.callState}
          callStatusReason={p2p.callStatusReason}
          callDurationSec={p2p.callDurationSec}
          callStats={p2p.callStats}
          localMedia={p2p.localMedia}
          remoteMedia={p2p.remoteMedia}
          audioInterruption={p2p.audioInterruption}
          lastError={p2p.lastError}
          onToggleMic={p2p.toggleMicrophone}
          onToggleCamera={p2p.toggleCamera}
          onSwitchCamera={p2p.switchCamera}
          onToggleSpeaker={p2p.toggleSpeaker}
          onReconnect={p2p.reconnectToHost}
          onEndCall={p2p.endCall}
        />
      ) : (
        <SafeAreaView style={styles.safeArea}>
          <StatusHeader
            mode={p2p.mode}
            networkInfo={p2p.networkInfo}
            connectionStatus={p2p.connectionStatus}
            logCount={p2p.logs.length}
            onBack={p2p.leaveRole}
            onOpenLogs={() => setLogsVisible(true)}
          />

          <PermissionBanner
            permissions={p2p.permissions}
            onRequestPermissions={p2p.ensurePermissions}
            onOpenSettings={p2p.openAppSettings}
          />

          <View style={styles.content}>
            {p2p.mode === 'home' ? (
              <HomeScreen
                networkInfo={p2p.networkInfo}
                onSelectMode={p2p.selectMode}
                onRefreshNetwork={p2p.refreshNetworkInfo}
                onCopyIp={ip => p2p.copyText(ip, 'Copied Local IP')}
              />
            ) : p2p.mode === 'host' ? (
              <HostScreen
                serverState={p2p.serverState}
                connectionStatus={p2p.connectionStatus}
                connectionMessage={p2p.connectionMessage}
                peerName={p2p.peerName}
                peerIp={p2p.peerIp}
                localPreviewActive={p2p.localPreviewActive}
                localMedia={p2p.localMedia}
                lastError={p2p.lastError}
                onStartServer={p2p.startServer}
                onStopServer={p2p.stopServer}
                onStartPreview={p2p.startLocalPreview}
                onStopPreview={p2p.stopLocalPreview}
                onSwitchCamera={p2p.switchCamera}
                onToggleCamera={p2p.toggleCamera}
                onCopyText={p2p.copyText}
              />
            ) : (
              <ClientScreen
                discoveredHosts={p2p.discoveredHosts}
                isDiscovering={p2p.isDiscovering}
                recentHost={p2p.recentHost}
                connectionStatus={p2p.connectionStatus}
                connectionMessage={p2p.connectionMessage}
                peerName={p2p.peerName}
                peerIp={p2p.peerIp}
                joinedRoomId={p2p.joinedRoomId}
                callState={p2p.callState}
                callStatusReason={p2p.callStatusReason}
                localPreviewActive={p2p.localPreviewActive}
                localMedia={p2p.localMedia}
                lastError={p2p.lastError}
                onStartDiscovery={p2p.startDiscovery}
                onStopDiscovery={p2p.stopDiscovery}
                onConnect={p2p.connectToHost}
                onDisconnect={p2p.disconnectFromHost}
                onReconnect={p2p.reconnectToHost}
                onStartCall={p2p.startVideoCall}
                onStartPreview={p2p.startLocalPreview}
                onStopPreview={p2p.stopLocalPreview}
                onSwitchCamera={p2p.switchCamera}
              />
            )}
          </View>
        </SafeAreaView>
      )}

      <ToastBanner message={p2p.toastMessage} />

      <IncomingCallModal
        visible={p2p.callState === 'incoming' && p2p.incomingCall !== null}
        incomingCall={p2p.incomingCall}
        permissions={p2p.permissions}
        onAccept={p2p.acceptCall}
        onReject={p2p.rejectCall}
        onOpenSettings={p2p.openAppSettings}
      />

      <DiagnosticsModal
        visible={logsVisible}
        logs={p2p.logs}
        onClose={() => setLogsVisible(false)}
        onClear={p2p.clearLogs}
      />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flex: 1,
  },
});

export default App;
