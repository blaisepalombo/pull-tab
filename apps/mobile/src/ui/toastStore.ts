import { Emitter } from '../data/storage';
import { toast as timing } from '../theme';

export interface ToastAction {
  label: string;
  /** Spoken with the toast, e.g. "Post this drink to the feed". */
  hint: string;
  onPress: () => void;
}

export interface ToastMessage {
  id: number;
  text: string;
  /** A quiet optional action (D-39). Ignoring it does nothing. */
  action?: ToastAction;
}

/** One short message at a time, replacing the last (D-36). Shown by `ToastHost`. */
export class ToastStore extends Emitter {
  private current: ToastMessage | null = null;
  private next = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  getSnapshot = (): ToastMessage | null => this.current;

  show(text: string, action?: ToastAction): void {
    if (this.timer) clearTimeout(this.timer);
    this.current = { id: ++this.next, text, ...(action ? { action } : null) };
    this.emit();
    this.timer = setTimeout(() => this.hide(), action ? timing.actionVisibleMs : timing.visibleMs);
  }

  hide(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.current = null;
    this.emit();
  }
}

export const toasts = new ToastStore();
