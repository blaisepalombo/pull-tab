import { createElement } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useFonts } from 'expo-font';
import { fontAssets } from '../theme/fonts';
import { size, space, stroke, ThemeProvider, useTheme } from '../theme';
import { Text } from '../ui/Text';

/**
 * The web demo on a computer: the app in a phone-sized frame, with a QR code to open it on a phone
 * (see `frameApp.ts`). Web only. The frame loads this same page, where the app runs as usual.
 */
export function DesktopPreview() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  if (!fontsLoaded && !fontError) return null;
  return (
    <ThemeProvider>
      <PreviewPage />
    </ThemeProvider>
  );
}

function PreviewPage() {
  const { colors } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const { phone, qr, sideWidth } = size.webPreview;
  // The app gets the full phone width inside the rule. On shorter screens the phone is shortened to
  // stay in view, and the app scrolls inside it.
  const screenHeight = Math.min(phone.height, windowHeight - 2 * space.xl - 2 * stroke.rule);
  const address = window.location.host;

  return (
    <View
      style={{
        flex: 1,
        minHeight: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.xxl,
        padding: space.xl,
        backgroundColor: colors.background,
      }}
    >
      <View
        style={{
          width: phone.width + 2 * stroke.rule,
          height: screenHeight + 2 * stroke.rule,
          borderWidth: stroke.rule,
          borderColor: colors.text,
          backgroundColor: colors.background,
        }}
      >
        {createElement('iframe', {
          src: window.location.href,
          title: 'Pull Tab app',
          // The Scan tab reads barcodes with the camera, which a frame only gets when it's allowed.
          allow: 'camera',
          style: { width: '100%', height: '100%', border: 'none', display: 'block' },
        })}
      </View>

      <View style={{ width: sideWidth, gap: space.md }}>
        <Text variant="displayLarge" accessibilityRole="header">
          Pull Tab
        </Text>
        <View style={{ height: stroke.rule, backgroundColor: colors.text }} />
        <Text>An energy drink tracker for phones, so on a computer it runs in this frame.</Text>

        <View style={{ gap: space.xs }}>
          <Text variant="label" color="textMuted">
            Open it on your phone
          </Text>
          {/* The QR image carries its own light margin and token colors, so it scans in both themes. */}
          {createElement('img', {
            src: '/demo-qr.svg',
            alt: `QR code for ${address}`,
            width: qr,
            height: qr,
            style: { width: qr, height: qr, display: 'block' },
          })}
          <Text variant="bodySmall" color="textMuted">
            {address}
          </Text>
        </View>

        <Text variant="bodySmall" color="textMuted" style={{ marginTop: space.xs }}>
          This is a demo: the drinks are invented, sign-in makes a demo user, and your collection stays in this browser.
        </Text>
      </View>
    </View>
  );
}
