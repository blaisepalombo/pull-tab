import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { Notifier } from './ReminderStore';

/** What a reminder carries, so tapping it opens the rating sheet for that log. */
export interface ReminderData {
  kind: 'rate';
  clientLogId: string;
}

export function isReminderData(data: unknown): data is ReminderData {
  const d = data as Partial<ReminderData> | null;
  return !!d && d.kind === 'rate' && typeof d.clientLogId === 'string';
}

/**
 * Local notifications only (#38): no server and no push token. Web has no scheduled
 * notifications, so reminders are off there.
 */
export function expoNotifier(): Notifier | null {
  if (Platform.OS === 'web') return null;
  // A reminder that arrives while the app is open still shows, quietly.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
  return {
    async requestPermission() {
      const current = await Notifications.getPermissionsAsync();
      if (current.granted) return true;
      if (!current.canAskAgain) return false;
      return (await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: false, allowBadge: false } })).granted;
    },
    async schedule(at, text, clientLogId) {
      const data: ReminderData = { kind: 'rate', clientLogId };
      return Notifications.scheduleNotificationAsync({
        content: { title: text.title, body: text.body, data: { ...data } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
      });
    },
    async cancel(notificationId) {
      await Notifications.cancelScheduledNotificationAsync(notificationId);
    },
  };
}
