import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AppState, Linking, Platform, ScrollView, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { RETAIL_BARCODE_TYPES } from '../../src/scan/scannerFormat';
import { useServices } from '../../src/data/services';
import { useScanHandler, type ScanNotice } from '../../src/scan/useScanHandler';
import { radius, scanTiming, size, space, stroke, useTheme } from '../../src/theme';
import { Button } from '../../src/ui/Button';
import { Screen } from '../../src/ui/Screen';
import { StatusLine } from '../../src/ui/StatusLine';
import { useTabBarClearance } from '../../src/ui/tabBarLayout';
import { TabHeader } from '../../src/ui/TabHeader';
import { Text } from '../../src/ui/Text';

/** Scan a can to log it (#11). Search stays underneath for cans that won't scan (D-26). */
export default function ScanScreen() {
  const router = useRouter();
  const clearance = useTabBarClearance();
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [focused, setFocused] = useState(false);
  const [torch, setTorch] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const { handle, notice, suspend, resume } = useScanHandler();
  // The offline demo build has only invented drinks (D-43).
  const demo = useServices().mode === 'seed';

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      resume();
      // The camera may have been switched on in Settings while away.
      void getPermission();
      return () => {
        setFocused(false);
        setTorch(false);
        suspend();
      };
    }, [resume, suspend, getPermission]),
  );

  // Coming back from Settings doesn't change focus, so check again when the app is active.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void getPermission();
    });
    return () => sub.remove();
  }, [getPermission]);

  const granted = permission?.granted === true;
  const scanning = focused && granted;

  // No read after a while usually means a dark store or a blurry, curved barcode.
  useEffect(() => {
    setShowHint(false);
    if (!scanning || notice) return;
    const timer = setTimeout(() => setShowHint(true), scanTiming.hintAfterMs);
    return () => clearTimeout(timer);
  }, [scanning, notice]);

  return (
    <Screen>
      {/* Scrolls when large text and a hint or notice don't fit above Search. */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: space.md, paddingBottom: space.md }}>
        <TabHeader title="Scan" />
        <StatusLine />
        {demo ? (
          <Text variant="bodySmall" color="textMuted">
            The demo's drinks are invented, so real cans won't match. Search finds them.
          </Text>
        ) : null}
        {granted ? (
          <>
            <Viewfinder>
              {scanning ? (
                <CameraView
                  style={{ flex: 1 }}
                  facing="back"
                  enableTorch={torch}
                  // The camera can take a second or two to start: count a can still in view from then.
                  onCameraReady={resume}
                  barcodeScannerSettings={{ barcodeTypes: [...RETAIL_BARCODE_TYPES] }}
                  onBarcodeScanned={({ data, type }) => void handle(data, type)}
                />
              ) : null}
            </Viewfinder>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
              <Text variant="bodySmall" color="textMuted" style={{ flex: 1 }}>
                Hold the barcode inside the frame.
              </Text>
              {Platform.OS !== 'web' ? (
                <Button
                  kind="outline"
                  label={torch ? 'Light off' : 'Light on'}
                  accessibilityLabel={torch ? 'Turn the light off' : 'Turn the light on'}
                  onPress={() => setTorch((t) => !t)}
                />
              ) : null}
            </View>
            {notice ? <NoticeLine notice={notice} /> : null}
            {!notice && showHint ? (
              <Text variant="bodySmall" color="textMuted" accessibilityLiveRegion="polite">
                Not reading? Turn on the light, hold the can still about a hand's width away, and keep the barcode flat in the frame.
              </Text>
            ) : null}
          </>
        ) : (
          <PermissionPanel
            loading={!permission}
            canAsk={permission?.canAskAgain !== false}
            onAllow={() => void requestPermission()}
          />
        )}
      </ScrollView>
      {/* Clears the floating tab bar, which already sits above the home indicator. */}
      <View style={{ paddingBottom: clearance }}>
        <Button kind="plain" label="Can't scan it? Search" onPress={() => router.push('/search')} />
      </View>
    </Screen>
  );
}

function Viewfinder({ children }: { children?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityLabel="Camera"
      style={{
        height: size.viewfinderHeight,
        backgroundColor: colors.well,
        borderWidth: stroke.hairline,
        borderColor: colors.lineStrong,
        borderRadius: radius.card,
        overflow: 'hidden',
      }}
    >
      {children}
    </View>
  );
}

function PermissionPanel({ loading, canAsk, onAllow }: { loading: boolean; canAsk: boolean; onAllow: () => void }) {
  if (loading) return <Viewfinder />;
  if (canAsk) {
    return (
      <View style={{ gap: space.sm }}>
        <Text variant="body">Pull Tab uses the camera to read a can's barcode. It only looks for barcodes and saves no pictures.</Text>
        <Button label="Allow camera" onPress={onAllow} />
      </View>
    );
  }
  return (
    <View style={{ gap: space.sm }}>
      <Text variant="body">Camera access is off for Pull Tab.</Text>
      {Platform.OS === 'web' ? (
        // A web page can't open the browser's settings, so say where to go instead.
        <Text variant="bodySmall" color="textMuted">
          Allow the camera in your browser's site settings, then reload. Or search for the drink instead.
        </Text>
      ) : (
        <>
          <Text variant="bodySmall" color="textMuted">
            Turn it on in Settings to scan, or search for the drink instead.
          </Text>
          <Button kind="outline" label="Open Settings" onPress={() => void Linking.openSettings()} />
        </>
      )}
    </View>
  );
}

function NoticeLine({ notice }: { notice: ScanNotice }) {
  if (notice.kind === 'looking') {
    return (
      <Text variant="bodySmall" color="textMuted" accessibilityLiveRegion="polite">
        Looking it up…
      </Text>
    );
  }
  return (
    <Text variant="body" accessibilityLiveRegion="polite">
      {notice.text}
    </Text>
  );
}
