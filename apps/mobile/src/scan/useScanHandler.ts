import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { gtinCandidates, type Gtin14 } from '@app/shared/gtin';
import type { BarcodeLookupResponse } from '@app/shared';
import { useServices, type Services } from '../data/services';
import { postIntent } from '../post/postIntent';
import { scanTiming } from '../theme';
import { resolveScan } from './resolveScan';
import { ScanGate } from './ScanGate';
import { scannerFormat } from './scannerFormat';

/** What the Scan tab shows under the camera after a scan that didn't open another screen. */
export type ScanNotice = { kind: 'looking' } | { kind: 'message'; text: string };

const MESSAGES = {
  invalid: "That barcode didn't read cleanly. Hold the can steady and try again.",
  ambiguous: 'This barcode matches more than one drink. Search for it instead.',
  offline: "Couldn't reach Pull Tab to look this can up. Check your connection and try again, or search for it.",
  serverDown: "Pull Tab isn't responding right now. Try again in a moment, or search for the drink.",
  failed: "Couldn't look this barcode up. Try again.",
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
 * then on the server. A found drink opens its page, where Add logs it (D-36); scanning alone
 * logs nothing.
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
          // The digits as scanned, so the screen shows what's printed on the can, and the format,
          // which an 8-digit code needs to be added (#14).
          router.push({ pathname: '/unknown', params: { code: raw, format } });
          return;
        }
        if (result.kind !== 'found') {
          show({ kind: 'message', text: MESSAGES[result.kind] }, true);
          return;
        }
        // Found: open the drink's page. Nothing is logged until Add there (D-36).
        show(null);
        if (Platform.OS !== 'web') void Haptics.selectionAsync();
        // Sent here by "What are you drinking?": compose the post instead (D-39).
        if (postIntent.take()) router.push({ pathname: '/post/compose', params: { drinkId: result.drinkId, gtin: result.gtin } });
        else router.push({ pathname: '/drink/[id]', params: { id: result.drinkId, gtin: result.gtin } });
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

  return { handle, notice, suspend, resume };
}
