import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '../theme/colors';

interface IconProps {
  color?: string;
  active?: boolean;
}

export function BrandCameraIcon() {
  return (
    <View style={styles.brandWrap}>
      <View style={styles.brandBody}>
        <View style={styles.brandPlayTriangle} />
      </View>
      <View style={styles.brandLens} />
    </View>
  );
}

export function DocumentIcon({ color = colors.textSecondary }: IconProps) {
  return (
    <View style={styles.smallBox}>
      <View style={[styles.docOutline, { borderColor: color }]}>
        <View style={[styles.docLineShort, { backgroundColor: color }]} />
        <View style={[styles.docLine, { backgroundColor: color }]} />
        <View style={[styles.docLine, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

export function WifiGlyph({ color = colors.primaryBright, large = false }: IconProps & { large?: boolean }) {
  return (
    <View style={large ? styles.wifiLargeBox : styles.wifiSmallBox}>
      <View style={[large ? styles.wifiArc3Lg : styles.wifiArc3Sm, { borderColor: color }]} />
      <View style={[large ? styles.wifiArc2Lg : styles.wifiArc2Sm, { borderColor: color }]} />
      <View style={[large ? styles.wifiArc1Lg : styles.wifiArc1Sm, { borderColor: color }]} />
      <View style={[large ? styles.wifiDotLg : styles.wifiDotSm, { backgroundColor: color }]} />
    </View>
  );
}

export function RouterIcon({ color = colors.primary }: IconProps) {
  return (
    <View style={styles.smallBox}>
      <View style={styles.routerAntennas}>
        <View style={[styles.routerAntenna, { backgroundColor: color }]} />
        <View style={[styles.routerAntenna, { backgroundColor: color }]} />
      </View>
      <View style={[styles.routerBox, { backgroundColor: color }]}>
        <View style={styles.routerLed} />
        <View style={styles.routerLed} />
      </View>
    </View>
  );
}

export function RefreshIcon({ color = colors.primaryBright }: IconProps) {
  return (
    <View style={styles.smallBox}>
      <View style={[styles.refreshArc, { borderColor: color }]} />
      <View style={[styles.refreshHead, { borderTopColor: color, borderRightColor: color }]} />
    </View>
  );
}

export function PlayIcon({ color = colors.white }: IconProps) {
  return (
    <View style={styles.box}>
      <View style={[styles.playTriangle, { borderLeftColor: color }]} />
    </View>
  );
}

export function UsersIcon({ color = colors.white }: IconProps) {
  return (
    <View style={styles.box}>
      <View style={styles.usersRow}>
        <View style={styles.userSingle}>
          <View style={[styles.userHead, { backgroundColor: color }]} />
          <View style={[styles.userBody, { backgroundColor: color }]} />
        </View>
        <View style={[styles.userSingle, styles.userSecond]}>
          <View style={[styles.userHeadSm, { backgroundColor: color }]} />
          <View style={[styles.userBodySm, { backgroundColor: color }]} />
        </View>
      </View>
    </View>
  );
}

export function BookIcon({ color = colors.textSecondary }: IconProps) {
  return (
    <View style={styles.smallBox}>
      <View style={styles.bookRow}>
        <View style={[styles.bookPage, { borderColor: color }]} />
        <View style={[styles.bookPage, styles.bookPageRight, { borderColor: color }]} />
      </View>
    </View>
  );
}

export function ChevronRightIcon({ color = colors.white }: IconProps) {
  return (
    <View style={styles.smallBox}>
      <View style={[styles.chevron, { borderTopColor: color, borderRightColor: color }]} />
    </View>
  );
}

export function MicIcon({ color = colors.white, active = true }: IconProps) {
  return (
    <View style={styles.box}>
      <View
        style={[
          styles.micCapsule,
          { borderColor: color },
          active ? { backgroundColor: color } : styles.transparentBg,
        ]}
      />
      <View style={[styles.micStandArc, { borderColor: color }]} />
      <View style={[styles.micStem, { backgroundColor: color }]} />
      {!active ? <View style={[styles.slash, { backgroundColor: colors.danger }]} /> : null}
    </View>
  );
}

export function CameraIcon({ color = colors.white, active = true }: IconProps) {
  return (
    <View style={styles.box}>
      <View style={styles.camRow}>
        <View
          style={[
            styles.camBody,
            { borderColor: color },
            active ? { backgroundColor: color } : styles.transparentBg,
          ]}
        />
        <View style={[styles.camLens, { borderLeftColor: color }]} />
      </View>
      {!active ? <View style={[styles.slash, { backgroundColor: colors.danger }]} /> : null}
    </View>
  );
}

export function FlipCameraIcon({ color = colors.white }: IconProps) {
  return (
    <View style={styles.box}>
      <View style={[styles.flipRing, { borderColor: color }]} />
      <View style={[styles.flipDot, { backgroundColor: color }]} />
    </View>
  );
}

export function SpeakerIcon({ color = colors.white, active = true }: IconProps) {
  return (
    <View style={styles.box}>
      <View style={styles.speakerRow}>
        <View style={[styles.speakerCone, { backgroundColor: color }]} />
        {active ? (
          <>
            <View style={[styles.waveSmall, { borderColor: color }]} />
            <View style={[styles.waveLarge, { borderColor: color }]} />
          </>
        ) : (
          <View style={[styles.speakerMuteBar, { backgroundColor: colors.warning }]} />
        )}
      </View>
    </View>
  );
}

export function PhoneIcon({ color = colors.white }: IconProps) {
  return (
    <View style={styles.box}>
      <View style={[styles.phoneArc, { borderColor: color }]} />
    </View>
  );
}

export function CopyIcon({ color = colors.primary }: IconProps) {
  return (
    <View style={styles.smallBox}>
      <View style={[styles.copyBack, { borderColor: color }]} />
      <View style={[styles.copyFront, { borderColor: color, backgroundColor: colors.surface }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallBox: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandWrap: {
    width: 34,
    height: 26,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBody: {
    width: 24,
    height: 20,
    borderRadius: 6,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandPlayTriangle: {
    width: 0,
    height: 0,
    marginLeft: 2,
    borderTopWidth: 4.5,
    borderBottomWidth: 4.5,
    borderLeftWidth: 7.5,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: colors.bg,
  },
  brandLens: {
    width: 0,
    height: 0,
    marginLeft: 1,
    borderTopWidth: 6,
    borderBottomWidth: 6,
    borderLeftWidth: 7,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: colors.primaryBright,
  },
  docOutline: {
    width: 13,
    height: 15,
    borderRadius: 2.5,
    borderWidth: 1.4,
    paddingHorizontal: 2,
    justifyContent: 'center',
    gap: 2,
  },
  docLineShort: {
    width: 5,
    height: 1.3,
    borderRadius: 1,
  },
  docLine: {
    width: 7,
    height: 1.3,
    borderRadius: 1,
  },
  wifiLargeBox: {
    width: 44,
    height: 36,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  wifiSmallBox: {
    width: 22,
    height: 18,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  wifiArc3Lg: {
    position: 'absolute',
    bottom: 2,
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 3.2,
    borderBottomColor: 'transparent',
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  wifiArc2Lg: {
    position: 'absolute',
    bottom: 2,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 3.2,
    borderBottomColor: 'transparent',
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  wifiArc1Lg: {
    position: 'absolute',
    bottom: 2,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 3.2,
    borderBottomColor: 'transparent',
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  wifiDotLg: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginBottom: 1,
  },
  wifiArc3Sm: {
    position: 'absolute',
    bottom: 1,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.9,
    borderBottomColor: 'transparent',
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  wifiArc2Sm: {
    position: 'absolute',
    bottom: 1,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    borderWidth: 1.9,
    borderBottomColor: 'transparent',
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  wifiArc1Sm: {
    position: 'absolute',
    bottom: 1,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    borderWidth: 1.9,
    borderBottomColor: 'transparent',
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  wifiDotSm: {
    width: 3.5,
    height: 3.5,
    borderRadius: 2,
    marginBottom: 0.5,
  },
  routerAntennas: {
    flexDirection: 'row',
    gap: 5,
    marginBottom: 1,
  },
  routerAntenna: {
    width: 1.8,
    height: 5,
    borderRadius: 1,
  },
  routerBox: {
    width: 15,
    height: 7,
    borderRadius: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingRight: 2.5,
    gap: 2,
  },
  routerLed: {
    width: 2,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.bg,
  },
  refreshArc: {
    width: 13,
    height: 13,
    borderRadius: 6.5,
    borderWidth: 1.8,
    borderRightColor: 'transparent',
  },
  refreshHead: {
    position: 'absolute',
    top: 2,
    right: 2.5,
    width: 4.5,
    height: 4.5,
    borderTopWidth: 1.8,
    borderRightWidth: 1.8,
  },
  playTriangle: {
    width: 0,
    height: 0,
    marginLeft: 3,
    borderTopWidth: 7,
    borderBottomWidth: 7,
    borderLeftWidth: 12,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  usersRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  userSingle: {
    alignItems: 'center',
  },
  userSecond: {
    marginLeft: -3,
  },
  userHead: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  userBody: {
    width: 12,
    height: 6.5,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    marginTop: 1.5,
  },
  userHeadSm: {
    width: 5.5,
    height: 5.5,
    borderRadius: 3,
    opacity: 0.88,
  },
  userBodySm: {
    width: 9,
    height: 5.5,
    borderTopLeftRadius: 4.5,
    borderTopRightRadius: 4.5,
    marginTop: 1.5,
    opacity: 0.88,
  },
  bookRow: {
    flexDirection: 'row',
  },
  bookPage: {
    width: 7,
    height: 11,
    borderWidth: 1.4,
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
  },
  bookPageRight: {
    marginLeft: -1.4,
    borderTopLeftRadius: 0,
    borderBottomLeftRadius: 0,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },
  chevron: {
    width: 8,
    height: 8,
    borderTopWidth: 2,
    borderRightWidth: 2,
    transform: [{ rotate: '45deg' }],
    marginLeft: -3,
  },
  micCapsule: {
    width: 8,
    height: 12,
    borderRadius: 4,
    borderWidth: 1.8,
  },
  micStandArc: {
    width: 14,
    height: 7,
    borderBottomLeftRadius: 7,
    borderBottomRightRadius: 7,
    borderWidth: 1.8,
    borderTopWidth: 0,
    marginTop: -4,
  },
  micStem: {
    width: 2,
    height: 3,
  },
  camRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  camBody: {
    width: 14,
    height: 11,
    borderRadius: 3,
    borderWidth: 1.8,
  },
  camLens: {
    width: 0,
    height: 0,
    borderTopWidth: 4,
    borderBottomWidth: 4,
    borderLeftWidth: 6,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    marginLeft: 1,
  },
  flipRing: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderTopColor: 'transparent',
  },
  flipDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    position: 'absolute',
  },
  speakerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  speakerCone: {
    width: 9,
    height: 11,
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  waveSmall: {
    width: 4,
    height: 9,
    borderRightWidth: 1.8,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  waveLarge: {
    width: 4,
    height: 14,
    borderRightWidth: 1.8,
    borderTopRightRadius: 6,
    borderBottomRightRadius: 6,
  },
  speakerMuteBar: {
    width: 6,
    height: 2,
    borderRadius: 1,
    marginLeft: 2,
  },
  phoneArc: {
    width: 18,
    height: 8,
    borderTopLeftRadius: 9,
    borderTopRightRadius: 9,
    borderWidth: 3,
    borderBottomWidth: 0,
  },
  slash: {
    position: 'absolute',
    width: 24,
    height: 2.2,
    borderRadius: 2,
    transform: [{ rotate: '-45deg' }],
  },
  copyBack: {
    position: 'absolute',
    top: 1,
    right: 1,
    width: 10,
    height: 11,
    borderRadius: 2,
    borderWidth: 1.5,
  },
  copyFront: {
    position: 'absolute',
    bottom: 1,
    left: 1,
    width: 10,
    height: 11,
    borderRadius: 2,
    borderWidth: 1.5,
  },
  transparentBg: {
    backgroundColor: 'transparent',
  },
});
