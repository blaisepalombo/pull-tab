import { useState } from 'react';
import { Switch, View } from 'react-native';
import { useReminders, useServices } from '../data/services';
import { minTapTarget, space, useTheme } from '../theme';
import { Text } from '../ui/Text';

/** Profile's switch for rating reminders (#38). Hidden where local notifications don't work (web). */
export function ReminderToggle() {
  const { reminders } = useServices();
  const { colors } = useTheme();
  const { loaded, enabled } = useReminders();
  const [blocked, setBlocked] = useState(false);
  if (!loaded || !reminders.available) return null;

  const set = async (on: boolean) => {
    setBlocked(false);
    if (on) setBlocked(!(await reminders.enable()));
    else await reminders.disable(new Date());
  };

  return (
    <View style={{ gap: space.xxs }}>
      <View style={{ minHeight: minTapTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Text variant="body" nativeID="reminder-label">
            Remind me to rate
          </Text>
          <Text variant="bodySmall" color="textMuted">
            About an hour after you log a drink, never late at night.
          </Text>
        </View>
        <Switch
          accessibilityLabelledBy="reminder-label"
          accessibilityLabel="Remind me to rate"
          value={enabled === true}
          onValueChange={(on) => void set(on)}
          trackColor={{ false: colors.line, true: colors.text }}
          thumbColor={colors.card}
        />
      </View>
      {blocked ? (
        <Text variant="bodySmall" color="textMuted" accessibilityLiveRegion="polite">
          Notifications are off for Pull Tab. You can turn them on in Settings.
        </Text>
      ) : null}
    </View>
  );
}
