import { Platform } from 'react-native';
import { size } from '../theme';

/** What the web page needs to decide whether to frame the app. */
export interface PreviewWindow {
  isTopWindow: boolean;
  width: number;
  finePointer: boolean;
}

/**
 * Pull Tab is a phone app. On a computer, the public web demo shows it in a phone-sized frame
 * beside a QR code instead of stretching it across the screen. The frame loads the same page,
 * and inside it the app runs as usual (it isn't the top window). Phones and narrow windows
 * always get the app itself.
 */
export function shouldFrameApp(w: PreviewWindow): boolean {
  return w.isTopWindow && w.finePointer && w.width >= size.webPreview.minWindowWidth;
}

function currentWindow(): PreviewWindow | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  let isTopWindow = true;
  try {
    isTopWindow = window.self === window.top;
  } catch {
    isTopWindow = false;
  }
  return {
    isTopWindow,
    width: window.innerWidth,
    finePointer: typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches,
  };
}

/** Decided once at load, so the page never swaps between the frame and the app. */
export const FRAME_APP_ON_THIS_PAGE: boolean = (() => {
  const w = currentWindow();
  return w ? shouldFrameApp(w) : false;
})();
