import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { useServices } from '../data/services';
import { barcodeLookupDeps } from '../scan/lookupDeps';
import { resolveScan } from '../scan/resolveScan';
import { searchTiming } from '../theme';
import { readTypedBarcode, type TypedBarcode, type TypedLookup } from './typedBarcode';

type Ready = Extract<TypedBarcode, { kind: 'ready' }>;
type Invalid = Extract<TypedBarcode, { kind: 'invalid' }>;

/**
 * While typing, a wrong 8- or 12-digit code is often the start of a longer one (8 of 12, 12 of an
 * EAN-13), so it only says "check the digits" once you submit. From 13 digits it says so after the
 * pause too.
 */
const invalidWhileTyping = (t: Invalid): TypedLookup =>
  t.reason === 'length' || t.digits.length >= 13 ? { kind: 'invalid', reason: t.reason } : { kind: 'hint' };

/** An 8-digit code is never looked up by itself: it may be the first 8 of 12 (review). */
const looksItselfUp = (t: Ready) => t.digits.length >= 12;

/**
 * Search's typed barcode digits, looked up like a scan (D-42): the phone's catalog, then
 * `GET /barcodes` with its live Open Food Facts lookup (D-37). It runs on submit, or once a whole,
 * valid code has been left alone for `searchTiming.typedLookupPauseMs`; never per keystroke.
 * A found drink opens its page with the barcode, as a scan does (D-36). `hasLocalHit` is true
 * when search already lists the drink, so nothing is sent.
 */
export function useTypedBarcodeLookup(query: string, hasLocalHit: boolean) {
  const services = useServices();
  const router = useRouter();
  const typed = useMemo(() => readTypedBarcode(query), [query]);
  const [state, setState] = useState<TypedLookup>({ kind: 'idle' });
  // Every edit bumps this, so an answer for digits no longer in the field is dropped.
  const request = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Found drinks by GTIN: coming back from the drink page doesn't open it again.
  const found = useRef(new Map<string, TypedLookup>());
  // The code being looked up right now: a second Search tap doesn't send it twice.
  const inFlight = useRef<string | null>(null);

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const run = useCallback(
    async (t: Ready) => {
      clearTimer();
      const id = ++request.current;
      const current = () => id === request.current;
      inFlight.current = t.gtin;
      setState({ kind: 'looking', digits: t.digits });
      try {
        const result = await resolveScan(barcodeLookupDeps(services), t.digits, t.format);
        if (!current()) return;
        switch (result.kind) {
          case 'found': {
            const next: TypedLookup = { kind: 'found', digits: t.digits, drinkId: result.drinkId, gtin: result.gtin };
            found.current.set(t.gtin, next);
            setState(next);
            router.push({ pathname: '/drink/[id]', params: { id: result.drinkId, gtin: result.gtin } });
            return;
          }
          case 'unknown':
            return setState({ kind: 'unknown', digits: t.digits, format: t.format });
          case 'invalid':
            return setState({ kind: 'invalid', reason: 'checkDigit' });
          case 'ambiguous':
            return setState({ kind: 'ambiguous' });
          default:
            return setState({ kind: result.kind, digits: t.digits });
        }
      } catch {
        if (current()) setState({ kind: 'failed', digits: t.digits });
      } finally {
        if (current()) inFlight.current = null;
      }
    },
    [router, services],
  );

  // Only an edit makes an answer stale. A lookup that finds the drink puts it on the phone, which
  // turns `hasLocalHit` on before the answer arrives; that must not cancel opening its page.
  const lastTyped = useRef(typed);
  useEffect(() => {
    clearTimer();
    if (lastTyped.current !== typed) {
      lastTyped.current = typed;
      request.current++;
      inFlight.current = null;
    }
    if (typed.kind === 'none' || hasLocalHit) {
      if (!inFlight.current) setState({ kind: 'idle' });
      return;
    }
    if (typed.kind === 'partial') return setState({ kind: 'hint' });
    if (typed.kind === 'invalid') {
      // 12 or more digits: say nothing until the pause rather than "type every digit".
      setState(typed.digits.length >= 12 ? { kind: 'idle' } : { kind: 'hint' });
      timer.current = setTimeout(() => setState(invalidWhileTyping(typed)), searchTiming.typedLookupPauseMs);
      return;
    }
    const seen = found.current.get(typed.gtin);
    if (seen) return setState(seen);
    if (!looksItselfUp(typed)) return setState({ kind: 'idle' });
    setState({ kind: 'looking', digits: typed.digits });
    timer.current = setTimeout(() => void run(typed), searchTiming.typedLookupPauseMs);
  }, [typed, hasLocalHit, run]);

  useEffect(
    () => () => {
      clearTimer();
      request.current++;
    },
    [],
  );

  /** The keyboard's Search key, or Try again: look up now. */
  const submit = useCallback(() => {
    if (hasLocalHit) return;
    if (typed.kind === 'invalid') {
      clearTimer();
      return setState({ kind: 'invalid', reason: typed.reason });
    }
    if (typed.kind !== 'ready' || inFlight.current === typed.gtin) return;
    const seen = found.current.get(typed.gtin);
    if (seen?.kind === 'found') {
      clearTimer();
      setState(seen);
      router.push({ pathname: '/drink/[id]', params: { id: seen.drinkId, gtin: seen.gtin } });
      return;
    }
    void run(typed);
  }, [typed, hasLocalHit, run, router]);

  /** Whole digits waiting for Search or "Look it up": the iOS number pad has no Search key. */
  const waiting = (typed.kind === 'ready' || typed.kind === 'invalid') && (state.kind === 'idle' || state.kind === 'hint') && !hasLocalHit;

  return { typed, state, submit, waiting };
}
