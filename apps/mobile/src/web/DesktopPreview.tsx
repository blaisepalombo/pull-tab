import { createElement } from 'react';
import { View } from 'react-native';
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
  const { phone, qr, sideWidth } = size.webPreview;
  // Keep the whole phone in view on shorter laptop screens; the app scrolls inside it.
  const frameHeight = Math.min(phone.height, window.innerHeight - 2 * space.xl);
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
      <View style={{ width: phone.width, height: frameHeight, borderWidth: stroke.rule, borderColor: colors.text, backgroundColor: colors.background }}>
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
        <Text>An energy drink tracker for iPhone and Android. It's built for phones, so on a computer it runs in this frame.</Text>
        <Text variant="label" color="textMuted">
          Open it on your phone
        </Text>
        <View style={{ width: qr, height: qr, backgroundColor: colors.card, borderWidth: stroke.hairline, borderColor: colors.line, padding: space.xs }}>
          {createElement('img', {
            src: '/demo-qr.svg',
            alt: `QR code for ${address}`,
            style: { width: '100%', height: '100%', display: 'block' },
          })}
        </View>
        <Text variant="bodySmall" color="textMuted">
          {address}
        </Text>
        <Text variant="bodySmall" color="textMuted">
          This is a demo: the drinks are invented, sign-in makes a demo user, and your collection stays in this browser.
        </Text>
      </View>
    </View>
  );
}
