import { useState } from 'react';
import { View } from 'react-native';
import { useServices } from '../data/services';
import { space } from '../theme';
import { Button } from '../ui/Button';
import { Text } from '../ui/Text';

/**
 * Asked once, the first time someone logs a drink (#38): whether to get a reminder to rate it
 * after they've had it. A yes asks the OS; the choice is kept, and Profile can change it.
 */
export function ReminderPrompt({ clientLogId, loggedAt, flavor }: { clientLogId: string; loggedAt: string; flavor: string | undefined }) {
  const { reminders } = useServices();
  // Decided once, so answering shows the result instead of the prompt vanishing.
  const [ask] = useState(() => reminders.shouldAsk());
  const [result, setResult] = useState<'on' | 'blocked' | 'off' | null>(null);
  const [busy, setBusy] = useState(false);
  if (!ask) return null;

  const yes = async () => {
    setBusy(true);
    const allowed = await reminders.enable();
    // This log is the first one: it gets its reminder too.
    if (allowed) await reminders.onLogged(clientLogId, new Date(loggedAt), flavor, new Date());
    setResult(allowed ? 'on' : 'blocked');
  };
  const no = async () => {
    setBusy(true);
    await reminders.disable(new Date());
    setResult('off');
  };

  if (result) {
    const text = {
      on: "We'll remind you about an hour after you log, never late at night. You can turn this off in Profile.",
      blocked: 'Notifications are off for Pull Tab. You can turn them on in Settings.',
      off: 'No reminders. You can turn them on in Profile.',
    }[result];
    return (
      <Text variant="bodySmall" color="textMuted" accessibilityLiveRegion="polite">
        {text}
      </Text>
    );
  }
  return (
    <View style={{ gap: space.xs }}>
      <Text variant="label">Want a reminder to rate it after you've had it?</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Button kind="outline" label="Remind me" disabled={busy} onPress={() => void yes()} />
        <Button kind="plain" label="No thanks" disabled={busy} onPress={() => void no()} />
      </View>
    </View>
  );
}
