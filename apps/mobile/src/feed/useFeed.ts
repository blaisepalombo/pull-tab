import { useCallback, useEffect, useRef, useState } from 'react';
import type { FeedEntry } from '@app/shared';
import { NetworkFailure } from '../data/api/ApiClient';
import { useServices, useSession } from '../data/services';
import { deletePost, fetchFeed, hideUser } from './feedApi';

export type FeedStatus = 'loading' | 'ready' | 'offline' | 'failed';

export interface FeedState {
  entries: FeedEntry[];
  status: FeedStatus;
  /** True while a later page is loading. */
  loadingMore: boolean;
  hasMore: boolean;
  refreshing: boolean;
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
  /** Deletes your post. False when it couldn't be deleted. */
  remove: (postId: string) => Promise<boolean>;
  /** Hides someone from your feed and drops their posts from the list. */
  hide: (userId: string) => Promise<boolean>;
}

/** The feed from the API (D-39), newest first, a page at a time. */
export function useFeed(): FeedState {
  const services = useServices();
  const session = useSession();
  const api = services.api;
  const signedIn = !!session;
  const [entries, setEntries] = useState<FeedEntry[]>([]);
  const [status, setStatus] = useState<FeedStatus>('loading');
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // Answers from an older request (before a refresh, or another account) are dropped.
  const generation = useRef(0);

  const refresh = useCallback(async () => {
    if (!api) return;
    const mine = ++generation.current;
    setRefreshing(true);
    try {
      const page = await fetchFeed(api, signedIn);
      if (mine !== generation.current) return;
      setEntries(page.items);
      setCursor(page.nextCursor);
      setStatus('ready');
    } catch (e) {
      if (mine !== generation.current) return;
      setStatus((was) => (was === 'ready' ? 'ready' : e instanceof NetworkFailure ? 'offline' : 'failed'));
    } finally {
      if (mine === generation.current) setRefreshing(false);
    }
  }, [api, signedIn]);

  useEffect(() => {
    setEntries([]);
    setCursor(null);
    setStatus('loading');
    void refresh();
  }, [refresh]);

  const loadMore = useCallback(async () => {
    if (!api || !cursor || loadingMore) return;
    const mine = generation.current;
    setLoadingMore(true);
    try {
      const page = await fetchFeed(api, signedIn, cursor);
      if (mine !== generation.current) return;
      setEntries((was) => [...was, ...page.items.filter((e) => !was.some((w) => w.id === e.id))]);
      setCursor(page.nextCursor);
    } catch {
      // The list stays as it is; scrolling again tries again.
    } finally {
      setLoadingMore(false);
    }
  }, [api, cursor, loadingMore, signedIn]);

  const remove = useCallback(
    async (postId: string) => {
      if (!api) return false;
      try {
        await deletePost(api, postId);
      } catch {
        return false;
      }
      setEntries((was) => was.filter((e) => e.id !== postId));
      return true;
    },
    [api],
  );

  const hide = useCallback(
    async (userId: string) => {
      if (!api) return false;
      try {
        await hideUser(api, userId);
      } catch {
        return false;
      }
      setEntries((was) => was.filter((e) => e.user.id !== userId));
      return true;
    },
    [api],
  );

  return { entries, status, loadingMore, hasMore: !!cursor, refreshing, refresh, loadMore, remove, hide };
}
