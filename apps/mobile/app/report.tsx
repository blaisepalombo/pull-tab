import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { ReportRequest } from '@app/shared/types';
import { space } from '../src/theme';
import { Button } from '../src/ui/Button';
import { OptionRow } from '../src/ui/OptionRow';
import { Screen } from '../src/ui/Screen';
import { ScreenHeader } from '../src/ui/ScreenHeader';
import { Text } from '../src/ui/Text';

type Target = NonNullable<ReportRequest['target']>;

const REASONS: { value: ReportRequest['reason']; label: string }[] = [
  { value: 'spam', label: 'Spam' },
  { value: 'offensive', label: 'Offensive' },
  { value: 'other', label: 'Something else' },
];

/**
 * Report a feed entry, its photo or its note (D-20). Reports go to the admin queue
 * (D-21) once the feed API exists; until then this only confirms.
 */
export default function ReportScreen() {
  const router = useRouter();
  const { hasPhoto, hasNote } = useLocalSearchParams<{ entryId: string; hasPhoto?: string; hasNote?: string }>();
  const targets: { value: Target; label: string }[] = [
    ...(hasPhoto === '1' ? [{ value: 'photo' as const, label: 'The photo' }] : []),
    ...(hasNote === '1' ? [{ value: 'note' as const, label: 'The note' }] : []),
    { value: 'entry', label: 'The whole entry' },
  ];
  const [target, setTarget] = useState<Target>(targets[0]?.value ?? 'entry');
  const [reason, setReason] = useState<ReportRequest['reason'] | null>(null);
  const [sent, setSent] = useState(false);

  return (
    <Screen>
      <View style={{ flex: 1, gap: space.lg }}>
        <ScreenHeader title="Report" small />
        {sent ? (
          <Text variant="body" accessibilityLiveRegion="polite">
            Thanks. Someone will review it.
          </Text>
        ) : (
          <>
            {targets.length > 1 ? (
              <View style={{ gap: space.xs }}>
                <Text variant="monoLabel" color="textMuted">
                  What's wrong
                </Text>
                <View>
                  {targets.map((t) => (
                    <OptionRow key={t.value} label={t.label} selected={t.value === target} onPress={() => setTarget(t.value)} />
                  ))}
                </View>
              </View>
            ) : null}
            <View style={{ gap: space.xs }}>
              <Text variant="monoLabel" color="textMuted">
                Reason
              </Text>
              <View>
                {REASONS.map((r) => (
                  <OptionRow key={r.value} label={r.label} selected={r.value === reason} onPress={() => setReason(r.value)} />
                ))}
              </View>
            </View>
          </>
        )}
      </View>
      <View style={{ gap: space.xs, paddingBottom: space.xl }}>
        {sent ? (
          <Button label="Done" onPress={() => router.back()} />
        ) : (
          <>
            <Button label="Send report" disabled={!reason} onPress={() => setSent(true)} />
            <Button kind="plain" label="Cancel" onPress={() => router.back()} />
          </>
        )}
      </View>
    </Screen>
  );
}
