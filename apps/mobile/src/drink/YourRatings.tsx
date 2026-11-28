import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Id } from '@app/shared/types';
import { lastLog, ratedLogs } from '../data/collection/ratings';
import { useCollection, useServices } from '../data/services';
import { formatStampDate } from '../format/format';
import { opacity, space, stroke, useTheme } from '../theme';
import { Button } from '../ui/Button';
import { RatingMarks } from '../ui/RatingMarks';
import { Text } from '../ui/Text';

/**
 * Your ratings of a drink on its page (D-35): "Rate your last log", then your rated logs, newest
 * first. Logs you didn't rate are never listed and nothing is counted (D-12). A row opens it
 * in the rating sheet to edit or clear.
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
    <View style={{ gap: space.sm }}>
      {/* Once the last log is rated, its row below is the way to edit it. */}
      {last && last.rating === null ? <Button kind="outline" label="Rate your last log" onPress={() => router.push(`/rate/${last.clientLogId}`)} /> : null}
      {rated.length > 0 ? (
        <View>
          <Text variant="monoLabel" color="textMuted" accessibilityRole="header" style={{ paddingBottom: space.xs }}>
            Your ratings
          </Text>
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
        </View>
      ) : null}
    </View>
  );
}
