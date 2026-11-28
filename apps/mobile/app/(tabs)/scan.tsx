import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AppState, Linking, Platform, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { lastLog } from '../../src/data/collection/ratings';
import { useCatalog, useCollection } from '../../src/data/services';
import { RETAIL_BARCODE_TYPES } from '../../src/scan/scannerFormat';
import { ReminderPrompt } from '../../src/reminders/ReminderPrompt';
import { SizePrompt } from '../../src/scan/SizePrompt';
import { useScanHandler, type ScanNotice } from '../../src/scan/useScanHandler';
import { radius, scanTiming, size, space, stroke, useTheme } from '../../src/theme';
import { Button } from '../../src/ui/Button';
import { Screen } from '../../src/ui/Screen';
import { StatusLine } from '../../src/ui/StatusLine';
import { TabHeader } from '../../src/ui/TabHeader';
import { Text } from '../../src/ui/Text';

/** Scan a can to log it (#11). Search stays underneath for cans that won't scan (D-26). */
export default function ScanScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [focused, setFocused] = useState(false);
  const [torch, setTorch] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const { handle, notice, suspend, resume, dismiss } = useScanHandler();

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
      <View style={{ flex: 1, gap: space.md }}>
        <TabHeader title="Scan" />
        <StatusLine />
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
            {notice ? <NoticeLine notice={notice} onDone={dismiss} /> : null}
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
      </View>
      <View style={{ paddingBottom: insets.bottom + space.md }}>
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
      <Text variant="bodySmall" color="textMuted">
        Turn it on in Settings to scan, or search for the drink instead.
      </Text>
      <Button kind="outline" label="Open Settings" onPress={() => void Linking.openSettings()} />
    </View>
  );
}

function NoticeLine({ notice, onDone }: { notice: ScanNotice; onDone: () => void }) {
  const router = useRouter();
  const catalog = useCatalog();
  const snapshot = useCollection();
  if (notice.kind === 'looking') {
    return (
      <Text variant="bodySmall" color="textMuted" accessibilityLiveRegion="polite">
        Looking it up…
      </Text>
    );
  }
  if (notice.kind === 'message') {
    return (
      <Text variant="body" accessibilityLiveRegion="polite">
        {notice.text}
      </Text>
    );
  }
  const drink = catalog.drink(notice.drinkId);
  const brand = drink ? catalog.brand(drink.brandId)?.name : undefined;
  // The log just made is this drink's newest.
  const justLogged = (notice.clientLogId && snapshot.logs.get(notice.clientLogId)) || lastLog(snapshot, notice.drinkId);
  return (
    <View style={{ gap: space.sm }} accessibilityLiveRegion="polite">
      <View style={{ gap: space.xxs }}>
        <Text variant="title">Logged again</Text>
        {drink ? <Text variant="bodySmall" color="textMuted">{[brand, drink.flavor].filter(Boolean).join(' ')}. It's already in your collection.</Text> : null}
      </View>
      {notice.askSize ? <SizePrompt gtin={notice.gtin} /> : null}
      {justLogged ? <ReminderPrompt clientLogId={justLogged.clientLogId} loggedAt={justLogged.seenAt} flavor={drink?.flavor} /> : null}
      {/* Done comes first: a rating isn't asked for at log time, only offered (D-35). */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Button kind="outline" label="Done" onPress={onDone} />
        {justLogged ? <Button kind="plain" label="Rate now" onPress={() => router.push(`/rate/${justLogged.clientLogId}`)} /> : null}
      </View>
    </View>
  );
}
