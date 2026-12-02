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

/** True when this page is the app running inside the desktop frame. */
export const RUNNING_IN_FRAME: boolean = (() => {
  const w = currentWindow();
  return w ? !w.isTopWindow : false;
})();

/**
 * Inside the desktop frame, the browser's own scrollbars would take the app's width and look like a
 * desktop page, not a phone. Phones draw no scrollbar, so the frame hides them too (scrolling still works).
 */
export function hideScrollbarsInFrame(): void {
  if (!RUNNING_IN_FRAME || typeof document === 'undefined') return;
  const style = document.createElement('style');
  style.textContent = '* { scrollbar-width: none; } *::-webkit-scrollbar { display: none; }';
  document.head.appendChild(style);
}
