import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { isReminderData } from './expoNotifier';

/**
 * Tapping a rating reminder opens the rating sheet for that log, whether the app was closed or in
 * the background (#38). Each tap is handled once.
 */
function useNativeReminderLinks(): void {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = response.notification.request.identifier;
    const data: unknown = response.notification.request.content.data;
    if (handled.current === id || !isReminderData(data)) return;
    handled.current = id;
    router.push(`/rate/${encodeURIComponent(data.clientLogId)}`);
    void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
  }, [response, router]);
}

/** Web has no local notifications (the native call throws there), so there's nothing to open. */
export const useReminderLinks: () => void = Platform.OS === 'web' ? () => undefined : useNativeReminderLinks;
