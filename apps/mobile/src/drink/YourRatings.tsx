import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Id } from '@app/shared/types';
import { lastLog, ratedLogs } from '../data/collection/ratings';
import { useCollection, useServices } from '../data/services';
import { formatStampDate } from '../format/format';
import { opacity, space, stroke, useTheme } from '../theme';
import { Button } from '../ui/Button';
import { PencilIcon } from '../ui/Icons';
import { RatingMarks } from '../ui/RatingMarks';
import { Text } from '../ui/Text';

/**
 * Your ratings of a drink, a quiet extra on its page (D-35, D-36): "Rate" opens the sheet for your
 * latest log, then your rated logs, newest first. Logs you didn't rate are never listed and
 * nothing is counted (D-12). A row opens that rating to edit or clear.
 */
export function YourRatings({ drinkId }: { drinkId: Id }) {
  const router = useRouter();
  const { colors } = useTheme();
  const { sync } = useServices();
  const snapshot = useCollection();
  const rated = ratedLogs(snapshot, drinkId);
  const last = lastLog(snapshot, drinkId);

  // Ratings made on another phone come from the server; the phone's own show right away.
  useEffect(() => {
    void sync?.fetchRatings(drinkId);
  }, [sync, drinkId]);

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: space.xs }}>
        <Text variant="monoLabel" color="textMuted" accessibilityRole="header">
          Your ratings
        </Text>
        {/* Rates the latest log; once rated, its row below edits it. */}
        {last && last.rating === null ? (
          <Button
            kind="outline"
            compact
            label="Rate"
            icon={<PencilIcon small />}
            accessibilityLabel="Rate your latest log"
            onPress={() => router.push(`/rate/${last.clientLogId}`)}
          />
        ) : null}
      </View>
      {rated.map((log) => (
        <Pressable
          key={log.clientLogId}
          accessibilityRole="button"
          accessibilityLabel={[formatStampDate(log.seenAt), `rated ${log.rating} of 5`, log.note?.replace(/[.\s]+$/, ''), 'edit'].filter(Boolean).join(', ')}
          onPress={() => router.push(`/rate/${log.clientLogId}`)}
          style={({ pressed }) => ({
            paddingVertical: space.sm,
            borderTopWidth: stroke.hairline,
            borderTopColor: colors.line,
            gap: space.xxs,
            opacity: pressed ? opacity.pressed : 1,
          })}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text variant="dataSmall" color="textMuted">
              {formatStampDate(log.seenAt)}
            </Text>
            <RatingMarks value={log.rating} />
          </View>
          {log.note ? (
            <Text variant="bodySmall" numberOfLines={3}>
              {log.note}
            </Text>
          ) : null}
        </Pressable>
      ))}
      {rated.length === 0 ? (
        <Text variant="bodySmall" color="textMuted" style={{ paddingTop: space.xxs }}>
          Rate it once you've had it.
        </Text>
      ) : null}
    </View>
  );
}
