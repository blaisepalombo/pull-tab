import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { randomUUID } from 'expo-crypto';
import type { AuthProvider } from '@app/shared/types';
import type { AuthService, Session } from './auth/AuthService';
import { StubAuthService } from './auth/StubAuthService';
import { platformTokenStore } from './auth/TokenStore';
import type { CatalogSource } from './catalog/CatalogSource';
import { CatalogStore, type CatalogView } from './catalog/CatalogStore';
import { SeedCatalogSource } from './catalog/SeedCatalogSource';
import { CollectionStore, type CollectionSnapshot } from './collection/CollectionStore';
import { asyncStorage } from './storage';

export interface Services {
  catalog: CatalogStore;
  catalogSource: CatalogSource;
  collection: CollectionStore;
  auth: AuthService;
}

export function createServices(): Services {
  const providers: AuthProvider[] = Platform.OS === 'android' ? ['google'] : ['apple', 'google'];
  return {
    catalog: new CatalogStore(asyncStorage),
    catalogSource: new SeedCatalogSource(),
    collection: new CollectionStore(asyncStorage, randomUUID),
    auth: new StubAuthService(platformTokenStore(), providers),
  };
}

/** Loads saved state, keeps the collection on the signed-in user, then syncs the catalog. */
export async function startServices(s: Services): Promise<() => void> {
  await s.catalog.load();
  await s.auth.restore();
  await s.collection.setUser(s.auth.getSnapshot()?.user.id ?? null);
  const unsubscribe = s.auth.subscribe(() => {
    void s.collection.setUser(s.auth.getSnapshot()?.user.id ?? null).catch(() => undefined);
  });
  await s.catalog.syncAll(s.catalogSource).catch(() => undefined);
  return unsubscribe;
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
