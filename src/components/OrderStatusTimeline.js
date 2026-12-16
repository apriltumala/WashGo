import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, Spacing } from '../constants/theme';
import { formatDateTime } from '../lib/format';
import { ORDER_FLOW } from '../types/database';
export function OrderStatusTimeline({ currentStatus, history }) {
    if (currentStatus === 'Cancelled') {
        const cancelEvent = history.find((h) => h.status === 'Cancelled');
        return (<View style={styles.cancelledBox}>
        <Ionicons name="close-circle" size={24} color={Colors.danger}/>
        <View style={styles.cancelledTextWrap}>
          <Text style={styles.cancelledTitle}>Order Cancelled</Text>
          <Text style={styles.cancelledSub}>
            {cancelEvent ? formatDateTime(cancelEvent.created_at) : 'Cancelled before processing'}
          </Text>
        </View>
      </View>);
    }
    const currentIdx = ORDER_FLOW.indexOf(currentStatus);
    return (<View style={styles.container}>
      {ORDER_FLOW.map((step, index) => {
            const isReached = index <= currentIdx;
            const isCurrent = index === currentIdx;
            const event = history.find((h) => h.status === step);
            const isLast = index === ORDER_FLOW.length - 1;
            return (<View key={step} style={styles.row}>
            <View style={styles.rail}>
              <View style={[
                    styles.dot,
                    isReached ? styles.dotReached : styles.dotPending,
                    isCurrent && styles.dotCurrent,
                ]}>
                {isReached ? (<Ionicons name="checkmark" size={12} color={Colors.white}/>) : null}
              </View>
              {!isLast ? (<View style={[
                        styles.line,
                        index < currentIdx ? styles.lineReached : styles.linePending,
                    ]}/>) : null}
            </View>
            <View style={styles.content}>
              <Text style={[styles.stepTitle, isReached && styles.stepTitleReached]}>
                {step}
              </Text>
              <Text style={styles.stepTime}>
                {event ? formatDateTime(event.created_at) : isReached ? 'Completed' : 'Upcoming'}
              </Text>
              {event?.note ? <Text style={styles.stepNote}>{event.note}</Text> : null}
            </View>
          </View>);
        })}
    </View>);
}
const styles = StyleSheet.create({
    container: {
        paddingVertical: Spacing.xs,
    },
    row: {
        flexDirection: 'row',
        minHeight: 58,
    },
    rail: {
        width: 28,
        alignItems: 'center',
    },
    dot: {
        width: 24,
        height: 24,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    dotReached: {
        backgroundColor: Colors.primary,
    },
    dotPending: {
        backgroundColor: Colors.surface,
        borderWidth: 1.5,
        borderColor: Colors.border,
    },
    dotCurrent: {
        borderWidth: 3,
        borderColor: Colors.primarySoft,
    },
    line: {
        width: 2,
        flex: 1,
        marginVertical: 3,
    },
    lineReached: {
        backgroundColor: Colors.primary,
    },
    linePending: {
        backgroundColor: Colors.border,
    },
    content: {
        flex: 1,
        paddingLeft: Spacing.md,
        paddingBottom: Spacing.md,
    },
    stepTitle: {
        fontSize: 15,
        fontWeight: '600',
        color: Colors.textMuted,
    },
    stepTitleReached: {
        color: Colors.text,
        fontWeight: '700',
    },
    stepTime: {
        fontSize: 12,
        color: Colors.textSecondary,
        marginTop: 2,
    },
    stepNote: {
        fontSize: 12,
        color: Colors.primaryDark,
        marginTop: 2,
    },
    cancelledBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.dangerBg,
        padding: Spacing.md,
        borderRadius: 12,
        gap: Spacing.md,
    },
    cancelledTextWrap: {
        flex: 1,
    },
    cancelledTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: Colors.danger,
    },
    cancelledSub: {
        fontSize: 12,
        color: Colors.textSecondary,
        marginTop: 2,
    },
});
