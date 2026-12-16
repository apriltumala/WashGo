import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors, Radius, Spacing } from '../constants/theme';
export function SimpleBarChart({ data, barColor = Colors.primary, }) {
    const maxVal = Math.max(...data.map((d) => d.value), 1);
    return (<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chartRow}>
      {data.map((item) => {
            const heightPct = Math.max((item.value / maxVal) * 100, item.value > 0 ? 8 : 3);
            return (<View key={item.label} style={styles.barColumn}>
            <Text style={styles.valueText}>{item.displayValue}</Text>
            <View style={styles.barTrack}>
              <View style={[
                    styles.barFill,
                    {
                        height: `${heightPct}%`,
                        backgroundColor: item.value > 0 ? barColor : Colors.border,
                    },
                ]}/>
            </View>
            <Text style={styles.labelText}>{item.label}</Text>
          </View>);
        })}
    </ScrollView>);
}
const styles = StyleSheet.create({
    chartRow: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: Spacing.sm,
        paddingVertical: Spacing.sm,
    },
    barColumn: {
        width: 44,
        alignItems: 'center',
        gap: 6,
    },
    valueText: {
        fontSize: 10,
        fontWeight: '700',
        color: Colors.textSecondary,
    },
    barTrack: {
        width: 22,
        height: 110,
        backgroundColor: Colors.surfaceMuted,
        borderRadius: Radius.sm,
        justifyContent: 'flex-end',
        overflow: 'hidden',
    },
    barFill: {
        width: '100%',
        borderRadius: Radius.sm,
    },
    labelText: {
        fontSize: 10,
        color: Colors.textMuted,
        fontWeight: '600',
    },
});
