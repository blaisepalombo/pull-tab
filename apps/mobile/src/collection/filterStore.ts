import { useSyncExternalStore } from 'react';
import { defaultFilter, type CollectionFilter } from './filters';

/** The Collection screen's filter, shared with the brand picker screen. Not persisted. */
let current: CollectionFilter = defaultFilter;
const listeners = new Set<() => void>();

export function setFilter(patch: Partial<CollectionFilter>): void {
  current = { ...current, ...patch };
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useFilter(): CollectionFilter {
  return useSyncExternalStore(subscribe, () => current);
}
