import React from 'react';
import { requireNativeComponent, StyleProp, ViewStyle } from 'react-native';

export interface VideoRendererProps {
  streamType: 'local' | 'remote';
  mirror?: boolean;
  zOrderMediaOverlay?: boolean;
  objectFit?: 'cover' | 'contain';
  style?: StyleProp<ViewStyle>;
}

const NativeVideoRendererView =
  requireNativeComponent<VideoRendererProps>('P2PVideoRendererView');

export function VideoRenderer({
  streamType,
  mirror = false,
  zOrderMediaOverlay = false,
  objectFit = 'cover',
  style,
}: VideoRendererProps) {
  return (
    <NativeVideoRendererView
      streamType={streamType}
      mirror={mirror}
      zOrderMediaOverlay={zOrderMediaOverlay}
      objectFit={objectFit}
      style={style}
    />
  );
}
