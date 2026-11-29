import { useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { ReportRequest } from '@app/shared/types';
import { ApiFailure, NetworkFailure, SessionExpired } from '../src/data/api/ApiClient';
import { useServices, useSession } from '../src/data/services';
import { hideUser, reportPost } from '../src/feed/feedApi';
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
 * Report a post, its photo or its note (D-20, D-39). Reports go to the review queue (D-21).
 * You can also hide the person from your own feed here.
 */
export default function ReportScreen() {
  const router = useRouter();
  const services = useServices();
  const { postId, userId, name, hasPhoto, hasNote } = useLocalSearchParams<{
    postId?: string;
    userId?: string;
    name?: string;
    hasPhoto?: string;
    hasNote?: string;
  }>();
  const targets: { value: Target; label: string }[] = [
    ...(hasPhoto === '1' ? [{ value: 'photo' as const, label: 'The photo' }] : []),
    ...(hasNote === '1' ? [{ value: 'note' as const, label: 'The note' }] : []),
    { value: 'entry', label: 'The whole post' },
  ];
  // The whole post unless the person chooses a part: reporting only the photo by accident is worse.
  const [target, setTarget] = useState<Target>('entry');
  const session = useSession();
  const [reason, setReason] = useState<ReportRequest['reason'] | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  const run = async (work: () => Promise<void>, doneText: string) => {
    if (sending.current || !services.api) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      await work();
      setDone(doneText);
    } catch (e) {
      // A post that's gone (deleted, or hidden meanwhile) needs no report.
      if (e instanceof ApiFailure && e.status === 404) setDone('This post is no longer in the feed.');
      else if (e instanceof SessionExpired) router.push('/sign-in');
      else setError(e instanceof NetworkFailure ? "Couldn't send. Check your connection and try again." : "Couldn't send. Try again.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const send = () =>
    run(() => reportPost(services.api!, postId ?? '', { reason: reason!, target }), 'Thanks. Someone will review it.');
  const hide = () =>
    run(async () => {
      await hideUser(services.api!, userId ?? '');
    }, `${name ?? 'They'} won't appear in your feed. You can show them again from Profile.`);

  return (
    <Screen>
      <View style={{ flex: 1, gap: space.lg }}>
        <ScreenHeader title="Report" small />
        {done ? (
          <Text variant="body" accessibilityLiveRegion="polite">
            {done}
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
            {error ? (
              <Text variant="bodySmall" accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}
          </>
        )}
      </View>
      <View style={{ gap: space.xs, paddingBottom: space.xl }}>
        {done ? (
          <Button label="Done" onPress={() => router.back()} />
        ) : !session ? (
          // Reports and hides belong to an account (D-06); a guest signs in first and comes back here.
          <>
            <Button label="Sign in to report" onPress={() => router.push('/sign-in')} />
            <Button kind="plain" label="Cancel" onPress={() => router.back()} />
          </>
        ) : (
          <>
            <Button label={busy ? 'Sending…' : 'Send report'} disabled={!reason || busy} onPress={() => void send()} />
            {userId && name ? (
              <>
                <Text variant="bodySmall" color="textMuted" numberOfLines={2}>
                  {`Or hide ${name}: their posts won't appear in your feed.`}
                </Text>
                <Button kind="outline" label="Hide from my feed" disabled={busy} onPress={() => void hide()} />
              </>
            ) : null}
            <Button kind="plain" label="Cancel" onPress={() => router.back()} />
          </>
        )}
      </View>
    </Screen>
  );
}
