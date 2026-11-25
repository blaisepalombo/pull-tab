import type { ReactNode } from 'react';
import { View } from 'react-native';
import { minTapTarget, size, space, stroke, useTheme } from '../theme';
import { Text } from './Text';

export interface Row {
  label: string;
  value: ReactNode;
}

/** Ruled data table: 1px ink rules top and bottom, hairlines between rows, muted labels, mono values. */
export function RuledTable({ rows }: { rows: Row[] }) {
  const { colors } = useTheme();
  return (
    <View style={{ borderBottomWidth: stroke.hairline, borderBottomColor: colors.text }}>
      {rows.map((row, i) => (
        <View
          key={row.label}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            minHeight: minTapTarget,
            paddingVertical: space.xxs,
            borderTopWidth: stroke.hairline,
            borderTopColor: i === 0 ? colors.text : colors.line,
          }}
        >
          <Text variant="bodySmall" color="textMuted" style={{ width: size.tableLabelWidth }}>
            {row.label}
          </Text>
          <View style={{ flex: 1 }}>
            {typeof row.value === 'string' ? <Text variant="data">{row.value}</Text> : row.value}
          </View>
        </View>
      ))}
    </View>
  );
}
