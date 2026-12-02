import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createServices, ServicesProvider, startServices } from '../src/data/services';
import { useReminderLinks } from '../src/reminders/useReminderLinks';
import { fontAssets } from '../src/theme/fonts';
import { duration, ThemeProvider, useTheme } from '../src/theme';
import { DesktopPreview } from '../src/web/DesktopPreview';
import { FRAME_APP_ON_THIS_PAGE, hideScrollbarsInFrame } from '../src/web/frameApp';

void SplashScreen.preventAutoHideAsync();
hideScrollbarsInFrame();

/** On a computer, the web demo shows the app in a phone frame instead (web only, decided at load). */
export default function RootLayout() {
  if (FRAME_APP_ON_THIS_PAGE) {
    void SplashScreen.hideAsync();
    return <DesktopPreview />;
  }
  return <AppRoot />;
}

function AppRoot() {
  const [services] = useState(createServices);
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let stop: (() => void) | undefined;
    startServices(services)
      .then((started) => {
        if (cancelled) started.stop();
        else stop = started.stop;
      })
      // A failed start still opens the app; the stores fall back to empty.
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setStarted(true);
      });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [services]);

  const ready = (fontsLoaded || !!fontError) && started;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ServicesProvider services={services}>
          <Navigator />
        </ServicesProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function Navigator() {
  const { name, colors } = useTheme();
  useReminderLinks();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style={name === 'ink' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'fade',
          animationDuration: duration.standard,
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="drink/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="sign-in" options={{ presentation: 'modal' }} />
        <Stack.Screen name="rate/[logId]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="brands" options={{ presentation: 'modal' }} />
        <Stack.Screen name="sort" options={{ presentation: 'modal' }} />
        <Stack.Screen name="search" options={{ presentation: 'modal' }} />
        <Stack.Screen name="unknown" options={{ presentation: 'modal' }} />
        <Stack.Screen name="add-drink" options={{ presentation: 'modal' }} />
        <Stack.Screen name="report" options={{ presentation: 'modal' }} />
        <Stack.Screen name="profile" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="about" options={{ animation: 'slide_from_right' }} />
      </Stack>
    </View>
  );
}
