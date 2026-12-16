import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, Spacing } from '../constants/theme';
import { ITEM_STATUS_FLOW } from '../types/database';

export function ItemProgressBar({ status }) {
    if (status === 'Cancelled') {
        return (<View style={styles.cancelledRow}>
        <Ionicons name="close-circle" size={14} color={Colors.danger}/>
        <Text style={styles.cancelledText}>Item cancelled</Text>
      </View>);
    }

    const currentIdx = ITEM_STATUS_FLOW.indexOf(status);

    return (<View style={styles.wrap}>
      <View style={styles.trackRow}>
        {ITEM_STATUS_FLOW.map((step, idx) => {
            const reached = currentIdx >= 0 && idx <= currentIdx;
            const current = idx === currentIdx;
            const isLast = idx === ITEM_STATUS_FLOW.length - 1;
            return (<React.Fragment key={step}>
              <View style={[
                    styles.dot,
                    reached ? styles.dotReached : styles.dotPending,
                    current && styles.dotCurrent,
                ]}>
                {reached ? <Ionicons name="checkmark" size={9} color={Colors.white}/> : null}
              </View>
              {!isLast ? (<View style={[
                        styles.bar,
                        currentIdx >= 0 && idx < currentIdx ? styles.barReached : styles.barPending,
                    ]}/>) : null}
            </React.Fragment>);
        })}
      </View>
      <View style={styles.labelsRow}>
        <Text style={styles.endLabel}>Pending</Text>
        <Text style={styles.midLabel}>{currentIdx >= 0 ? status : 'Pending'}</Text>
        <Text style={styles.endLabel}>Picked Up</Text>
      </View>
    </View>);
}

const styles = StyleSheet.create({
    wrap: {
        marginTop: Spacing.xs,
        gap: 4,
    },
    trackRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    dot: {
        width: 16,
        height: 16,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    dotReached: {
        backgroundColor: Colors.primary,
    },
    dotPending: {
        backgroundColor: Colors.surfaceMuted,
        borderWidth: 1.5,
        borderColor: Colors.border,
    },
    dotCurrent: {
        borderWidth: 2,
        borderColor: Colors.primarySoft,
    },
    bar: {
        flex: 1,
        height: 2.5,
        marginHorizontal: 2,
        borderRadius: 2,
    },
    barReached: {
        backgroundColor: Colors.primary,
    },
    barPending: {
        backgroundColor: Colors.border,
    },
    labelsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    endLabel: {
        fontSize: 10,
        color: Colors.textMuted,
        fontWeight: '600',
    },
    midLabel: {
        fontSize: 11,
        color: Colors.primaryDark,
        fontWeight: '700',
    },
    cancelledRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginTop: Spacing.xs,
    },
    cancelledText: {
        fontSize: 11,
        fontWeight: '600',
        color: Colors.danger,
    },
});
