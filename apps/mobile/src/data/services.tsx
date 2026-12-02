import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { randomUUID } from 'expo-crypto';
import type { PendingDrink } from '@app/shared';
import type { AuthProvider, Page } from '@app/shared/types';
import { config, type AppConfig } from '../config';
import { ApiClient } from './api/ApiClient';
import { ApiAuthService, devIdTokenSource } from './auth/ApiAuthService';
import type { AuthService, Session, SessionEnd } from './auth/AuthService';
import { StubAuthService } from './auth/StubAuthService';
import { demoTokenStore, platformTokenStore } from './auth/TokenStore';
import { ApiCatalogSource } from './catalog/ApiCatalogSource';
import type { CatalogSource } from './catalog/CatalogSource';
import { CatalogStore, type CatalogView } from './catalog/CatalogStore';
import { SeedCatalogSource } from './catalog/SeedCatalogSource';
import { CollectionStore, type CollectionSnapshot } from './collection/CollectionStore';
import { CollectionSync, type SyncSnapshot } from './collection/CollectionSync';
import { Connection, type ConnectionState } from './connection';
import { asyncStorage } from './storage';
import { SizeAnswerStore } from '../scan/SizeAnswerStore';
import { PendingDrinksStore } from './catalog/PendingDrinksStore';
import { expoNotifier } from '../reminders/expoNotifier';
import { ReminderStore, type ReminderSnapshot } from '../reminders/ReminderStore';
import { reminderTiming } from '../reminders/schedule';

export interface Services {
  /** `api` talks to the configured API; `seed` runs offline on the bundled demo catalog. */
  mode: 'api' | 'seed';
  catalog: CatalogStore;
  catalogSource: CatalogSource;
  collection: CollectionStore;
  auth: AuthService;
  /** Null in seed mode: there's nowhere to send logs. */
  sync: CollectionSync | null;
  connection: Connection;
  /** Null in seed mode. Looks up barcodes the phone's catalog doesn't have. */
  api: ApiClient | null;
  /** Answers to "What size was it?" (#11). */
  sizes: SizeAnswerStore;
  /** Local reminders to rate a log, on by default (D-35, D-36, #38). */
  reminders: ReminderStore;
  /** Your pending drinks from quick-add (D-37), laid over the catalog. */
  pending: PendingDrinksStore;
}

export function createServices(cfg: AppConfig = config): Services {
  const connection = new Connection();
  const collection = new CollectionStore(asyncStorage, randomUUID);
  const sizes = new SizeAnswerStore(asyncStorage);
  const pending = new PendingDrinksStore(asyncStorage);
  const reminders = new ReminderStore(
    asyncStorage,
    expoNotifier(),
    reminderTiming({ dev: __DEV__, delayMin: process.env.EXPO_PUBLIC_REMINDER_DELAY_MIN }),
  );
  if (!cfg.apiBaseUrl) {
    const providers: AuthProvider[] = Platform.OS === 'android' ? ['google'] : ['apple', 'google'];
    return {
      mode: 'seed',
      catalog: new CatalogStore(asyncStorage, 'seed'),
      catalogSource: new SeedCatalogSource(),
      collection,
      // On the web, the demo sign-in is kept in storage so a reload keeps your demo collection (D-43).
      auth: new StubAuthService(Platform.OS === 'web' ? demoTokenStore(asyncStorage) : platformTokenStore(), providers),
      sync: null,
      connection,
      api: null,
      sizes,
      reminders,
      pending,
    };
  }
  const api = new ApiClient(cfg.apiBaseUrl, undefined, connection.reportServer);
  const catalogSource = new ApiCatalogSource(api);
  const auth = new ApiAuthService(api, platformTokenStore(), devIdTokenSource(cfg.devIdToken));
  return {
    mode: 'api',
    catalog: new CatalogStore(asyncStorage, catalogSource.key),
    catalogSource,
    collection,
    auth,
    sync: new CollectionSync(api, collection, auth),
    connection,
    api,
    sizes,
    reminders,
    pending,
  };
}

/** Syncs the catalog, sends and pulls the collection, then sends size answers. Never throws. */
export async function syncNow(s: Services): Promise<void> {
  await s.catalog.syncAll(s.catalogSource).catch(() => undefined);
  await s.sync?.run().catch(() => undefined);
  const userId = s.auth.getSnapshot()?.user.id;
  if (s.api && userId) await s.sizes.flush(s.api, userId);
  if (s.api && userId) await fetchPendingDrinks(s.api, s.pending, userId, s.collection.queuedRemovals()).catch(() => undefined);
}

/** Your pending drinks from the server (D-37), every page; quiet when offline. */
async function fetchPendingDrinks(api: ApiClient, pending: PendingDrinksStore, userId: string, undone: ReadonlySet<string>): Promise<void> {
  const all: PendingDrink[] = [];
  let cursor: string | undefined;
  do {
    const page = await api.request<Page<PendingDrink>>('GET', '/me/pending-drinks', { auth: true, query: { cursor, limit: 100 } });
    all.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  // A drink an unsent Undo removed (D-41) is still listed by the server until the Undo is sent.
  await pending.replace(userId, all, undone);
}

/**
 * Loads saved state, keeps the collection on the signed-in user, then syncs. Syncs again
 * when the network comes back, when the app returns to the foreground, after every log or
 * edit, and after signing in.
 */
export interface Started {
  stop: () => void;
  /** The first sync. The app doesn't wait for it: the stored catalog shows right away (D-11). */
  synced: Promise<void>;
}

export async function startServices(s: Services): Promise<Started> {
  await s.catalog.load();
  await s.sizes.load();
  await s.reminders.load();
  await s.auth.restore();
  await s.collection.setUser(s.auth.getSnapshot()?.user.id ?? null);
  await s.pending.setUser(s.auth.getSnapshot()?.user.id ?? null);
  s.catalog.setPending(s.pending.getSnapshot());
  const stopPending = s.pending.subscribe(() => s.catalog.setPending(s.pending.getSnapshot()));

  let userId = s.auth.getSnapshot()?.user.id ?? null;
  const stopAuth = s.auth.subscribe(() => {
    const next = s.auth.getSnapshot()?.user.id ?? null;
    void s.pending.setUser(next);
    void s.collection
      .setUser(next)
      .then(() => {
        if (next && next !== userId) void s.sync?.run().catch(() => undefined);
        userId = next;
      })
      .catch(() => undefined);
  });
  s.collection.onLocalChange = () => void s.sync?.run().catch(() => undefined);
  // A reminder is cancelled once its log is rated or gone (refused by the server), and all of
  // them when nobody is signed in or another account is: a reminder is only for its own account.
  const stopReminders = s.collection.subscribe(() => {
    const { userId, logs } = s.collection.getSnapshot();
    void s.reminders.cancelWhere((id) => !userId || !logs.has(id) || logs.get(id)?.rating != null, new Date());
  });
  const stopNet = s.mode === 'api' ? s.connection.watch(() => void syncNow(s)) : () => undefined;
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') void syncNow(s);
  });

  const synced = syncNow(s);
  const stop = () => {
    stopAuth();
    stopPending();
    stopReminders();
    stopNet();
    appState.remove();
    s.sync?.stop();
    s.collection.onLocalChange = () => undefined;
  };
  return { stop, synced };
}

const ServicesContext = createContext<Services | null>(null);

export function ServicesProvider({ services, children }: { services: Services; children: ReactNode }) {
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}

export function useServices(): Services {
  const s = useContext(ServicesContext);
  if (!s) throw new Error('useServices must be used inside ServicesProvider');
  return s;
}

export function useCatalog(): CatalogView {
  const { catalog } = useServices();
  return useSyncExternalStore(catalog.subscribe, catalog.getSnapshot);
}

export function useCollection(): CollectionSnapshot {
  const { collection } = useServices();
  return useSyncExternalStore(collection.subscribe, collection.getSnapshot);
}

export function useSession(): Session | null {
  const { auth } = useServices();
  return useSyncExternalStore(auth.subscribe, auth.getSnapshot);
}

export function useSessionEnd(): SessionEnd {
  const { auth } = useServices();
  return useSyncExternalStore(auth.subscribe, auth.getEndedReason);
}

export function useConnection(): ConnectionState {
  const { connection } = useServices();
  return useSyncExternalStore(connection.subscribe, connection.getSnapshot);
}

const SYNCED: SyncSnapshot = { state: 'synced', refused: [] };
const noop = () => () => undefined;

export function useReminders(): ReminderSnapshot {
  const { reminders } = useServices();
  return useSyncExternalStore(reminders.subscribe, reminders.getSnapshot);
}

export function useSync(): SyncSnapshot {
  const { sync } = useServices();
  return useSyncExternalStore(sync?.subscribe ?? noop, sync?.getSnapshot ?? (() => SYNCED));
}
