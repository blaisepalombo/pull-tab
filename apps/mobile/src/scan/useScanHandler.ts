import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { gtinCandidates, type Gtin14 } from '@app/shared/gtin';
import type { BarcodeLookupResponse } from '@app/shared';
import { useServices, type Services } from '../data/services';
import { logDrink } from '../log/logDrink';
import { scanTiming } from '../theme';
import { resolveScan } from './resolveScan';
import { ScanGate } from './ScanGate';
import { scannerFormat } from './scannerFormat';

/** What the Scan tab shows under the camera after a scan that didn't open another screen. */
export type ScanNotice =
  /** `askSize`: decided once, so answering doesn't make the prompt vanish before its thanks. */
  | { kind: 'loggedAgain'; drinkId: string; gtin: Gtin14; askSize: boolean; clientLogId: string | null }
  | { kind: 'looking' }
  | { kind: 'message'; text: string };

const MESSAGES = {
  invalid: "That barcode didn't read cleanly. Hold the can steady and try again.",
  ambiguous: 'This barcode matches more than one drink. Search for it instead.',
  offline: "Couldn't reach Pull Tab to look this can up. Check your connection and try again, or search for it.",
  serverDown: "Pull Tab isn't responding right now. Try again in a moment, or search for the drink.",
  failed: "Couldn't log this drink. Try again.",
} as const;

/** A person is holding a can up: give up on the server well before the default timeout. */
const LOOKUP_TIMEOUT_MS = 5000;

/**
 * Whether to ask "What size was it?" for this scan: a single can whose size isn't known, not yet
 * asked about here. A multipack's barcode isn't asked about, since "it" would be the box.
 */
export function shouldAskSize(s: Services, drinkId: string, gtin: Gtin14): boolean {
  const variant = s.catalog.getSnapshot().variantsFor(drinkId).find((v) => v.gtin === gtin);
  return !!variant && variant.packCount === 1 && s.sizes.shouldAsk(gtin, variant.sizeMl);
}

/**
 * Handles barcodes from the camera: one at a time (ScanGate), looked up on the phone first and
 * then on the server, logged through the same path as search (D-26) into the offline queue.
 * A new drink opens the "added" moment; one already in the collection gets a quiet
 * "Logged again", with no counts (D-12).
 */
export function useScanHandler() {
  const services = useServices();
  const router = useRouter();
  const gate = useMemo(() => new ScanGate(), []);
  const [notice, setNotice] = useState<ScanNotice | null>(null);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((next: ScanNotice | null, autoClear = false) => {
    if (clearTimer.current) clearTimeout(clearTimer.current);
    clearTimer.current = null;
    setNotice(next);
    if (autoClear) clearTimer.current = setTimeout(() => setNotice(null), scanTiming.noticeMs);
  }, []);

  useEffect(
    () => () => {
      if (clearTimer.current) clearTimeout(clearTimer.current);
    },
    [],
  );

  const handle = useCallback(
    async (raw: string, type: string) => {
      const format = scannerFormat(type);
      // A QR code or other non-retail code on the can: ignore it and keep looking.
      if (!format) return;
      // Compared normalized (D-03), so one can read two ways is still one can.
      const ticket = gate.accept(gtinCandidates(raw, format)[0] ?? raw, Date.now());
      if (ticket === null) return;
      // The user left the tab mid-scan: past this point, don't navigate or show anything.
      const left = () => !gate.isCurrent(ticket);
      show({ kind: 'looking' });
      try {
        const api = services.api;
        const result = await resolveScan(
          {
            catalog: services.catalog.getSnapshot,
            ...(api
              ? {
                  lookup: (code, f) =>
                    api.request<BarcodeLookupResponse>('GET', `/barcodes/${encodeURIComponent(code)}`, {
                      query: { format: f },
                      timeoutMs: LOOKUP_TIMEOUT_MS,
                    }),
                  remember: (m) => services.catalog.remember(m.drink, m.variant),
                  syncCatalog: () => services.catalog.syncAll(services.catalogSource),
                }
              : null),
          },
          raw,
          format,
        );
        if (left()) return;
        if (result.kind === 'unknown') {
          show(null);
          // The digits as scanned, so the screen shows what's printed on the can.
          router.push({ pathname: '/unknown', params: { code: raw } });
          return;
        }
        if (result.kind !== 'found') {
          show({ kind: 'message', text: MESSAGES[result.kind] }, true);
          return;
        }
        const { outcome, clientLogId } = await logDrink(services, result.drinkId, new Date(), result.gtin);
        if (left()) return;
        if (outcome === 'needsSignIn') {
          show(null);
          router.push({ pathname: '/sign-in', params: { logDrinkId: result.drinkId, gtin: result.gtin } });
        } else if (outcome === 'added') {
          show(null);
          router.push({ pathname: '/added/[id]', params: { id: result.drinkId, gtin: result.gtin, log: clientLogId ?? '' } });
        } else if (outcome === 'alreadyLogged') {
          // A light tap, not the "new drink" feedback: rewards are for new drinks only (D-12).
          if (Platform.OS !== 'web') void Haptics.selectionAsync();
          // SizePrompt marks the barcode as asked once it's shown.
          const asking = shouldAskSize(services, result.drinkId, result.gtin);
          // Stays up until the next scan or leaving the tab, so "Rate this one" can be reached.
          show({ kind: 'loggedAgain', drinkId: result.drinkId, gtin: result.gtin, askSize: asking, clientLogId });
        } else {
          show({ kind: 'message', text: MESSAGES.failed }, true);
        }
      } catch {
        if (!left()) show({ kind: 'message', text: MESSAGES.failed }, true);
      } finally {
        gate.done(ticket, Date.now());
      }
    },
    [gate, router, services, show],
  );

  /** The tab lost focus: void a scan in progress and clear the notice. */
  const suspend = useCallback(() => {
    gate.suspend();
    show(null);
  }, [gate, show]);

  /** The tab is back: a can still in view isn't read again until it's moved away. */
  const resume = useCallback(() => gate.resume(Date.now()), [gate]);

  return { handle, notice, suspend, resume, dismiss: () => show(null) };
}
