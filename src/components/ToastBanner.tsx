import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';

interface Props {
  message: string | null;
}

export function ToastBanner({ message }: Props) {
  if (!message) {
    return null;
  }

  return (
    <View pointerEvents="none" style={styles.wrap}>
      <View style={styles.pill}>
        <Text style={styles.text}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 64,
    left: 20,
    right: 20,
    alignItems: 'center',
    zIndex: 50,
  },
  pill: {
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.primary,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    elevation: 6,
  },
  text: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
});
