import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { Gtin14 } from '@app/shared/gtin';
import type { Id } from '@app/shared/types';
import { Emitter } from '../data/storage';

/** `joined`: a quick-add that joined someone else's pending drink (D-37). */
export type ConfirmationKind = 'added' | 'saved' | 'joined';

export interface LogConfirmation {
  id: number;
  drinkId: Id;
  /** The log Undo removes (D-41). */
  clientLogId: string;
  kind: ConfirmationKind;
  /** The barcode to ask "What size was it?" about, or null when the size is known. */
  askSizeFor: Gtin14 | null;
}

/** The panel's line (D-41). Plain: no "logged", no counts (D-12, D-16). */
export function confirmationText(kind: ConfirmationKind): string {
  if (kind === 'joined') return 'Someone added this one already';
  return kind === 'added' ? 'New to your collection' : 'Saved';
}

/**
 * The one confirmation shown after a log, in the drink page's bottom bar (D-41). A store rather
 * than page state, so sign-in and quick-add can confirm a log made before the page was showing.
 * The panel times itself out; leaving the page clears it, and Undo goes with it.
 */
export class LogConfirmationStore extends Emitter {
  private current: LogConfirmation | null = null;
  private next = 0;

  getSnapshot = (): LogConfirmation | null => this.current;

  show(c: Omit<LogConfirmation, 'id'>): void {
    this.current = { ...c, id: ++this.next };
    this.emit();
  }

  /** Clears that confirmation only, so a newer one is never cleared by an older timer or page. */
  clear(match: { id?: number; drinkId?: Id } = {}): void {
    const c = this.current;
    if (!c || (match.id !== undefined && c.id !== match.id) || (match.drinkId !== undefined && c.drinkId !== match.drinkId)) return;
    this.current = null;
    this.emit();
  }
}

export const logConfirmations = new LogConfirmationStore();

/** A light tap and the panel, for a log that landed. */
export function confirmLog(c: Omit<LogConfirmation, 'id'>): void {
  if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  logConfirmations.show(c);
}
