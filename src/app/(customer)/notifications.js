import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, EmptyState, ErrorState, LoadingState, Screen, } from '../../components/ui';
import { Colors, Spacing } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { formatDateTime, getFriendlyErrorMessage } from '../../lib/format';
import { supabase } from '../../lib/supabase';
export default function NotificationsScreen() {
    const { profile } = useAuth();
    const router = useRouter();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState(null);
    const loadNotifications = useCallback(async () => {
        if (!profile?.id) {
            setLoading(false);
            return;
        }
        try {
            setErrorMsg(null);
            const { data, error } = await supabase
                .from('notifications')
                .select('*')
                .eq('user_id', profile.id)
                .order('created_at', { ascending: false })
                .limit(50);
            if (error)
                throw error;
            setItems(data ?? []);
        }
        catch (err) {
            setErrorMsg(getFriendlyErrorMessage(err));
        }
        finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [profile?.id]);
    useEffect(() => {
        loadNotifications();
    }, [loadNotifications]);
    useFocusEffect(useCallback(() => {
        loadNotifications();
    }, [loadNotifications]));
    useEffect(() => {
        if (!profile?.id)
            return;
        const channel = supabase
            .channel(`notif-list-${profile.id}`)
            .on('postgres_changes', {
            event: '*',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${profile.id}`,
        }, () => loadNotifications())
            .subscribe();
        return () => {
            supabase.removeChannel(channel);
        };
    }, [profile?.id, loadNotifications]);
    const markAsRead = async (notif) => {
        if (!notif.is_read) {
            try {
                const { error } = await supabase
                    .from('notifications')
                    .update({ is_read: true })
                    .eq('id', notif.id);
                if (!error) {
                    setItems((prev) => prev.map((n) => (n.id === notif.id ? { ...n, is_read: true } : n)));
                }
            }
            catch {
                // Keep UI responsive offline
            }
        }
        if (notif.booking_id) {
            router.push(`/(customer)/order/${notif.booking_id}`);
        }
    };
    const markAllRead = async () => {
        if (!profile?.id)
            return;
        try {
            const { error } = await supabase
                .from('notifications')
                .update({ is_read: true })
                .eq('user_id', profile.id)
                .eq('is_read', false);
            if (!error) {
                setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
            }
        }
        catch {
            // Ignore offline errors
        }
    };
    if (loading)
        return <LoadingState message="Loading notifications..."/>;
    if (errorMsg && items.length === 0) {
        return (<ErrorState message={errorMsg} onRetry={() => {
                setLoading(true);
                loadNotifications();
            }}/>);
    }
    const unreadCount = items.filter((n) => !n.is_read).length;
    return (<Screen refreshing={refreshing} onRefresh={() => {
            setRefreshing(true);
            loadNotifications();
        }}>
      {unreadCount > 0 ? (<Button title={`Mark All as Read (${unreadCount})`} variant="secondary" onPress={markAllRead}/>) : null}

      {items.length === 0 ? (<EmptyState icon="notifications-off-outline" title="No notifications yet" subtitle="You will receive updates here whenever your laundry status changes."/>) : (items.map((item) => (<Card key={item.id} onPress={() => markAsRead(item)} style={[styles.card, !item.is_read && styles.unreadCard]}>
            <View style={styles.row}>
              <View style={styles.iconWrap}>
                <Ionicons name={item.is_read ? 'notifications-outline' : 'notifications'} size={20} color={Colors.primary}/>
              </View>
              <View style={styles.textWrap}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.body}>{item.body}</Text>
                <Text style={styles.time}>{formatDateTime(item.created_at)}</Text>
              </View>
              {!item.is_read ? <View style={styles.unreadDot}/> : null}
            </View>
          </Card>)))}
    </Screen>);
}
const styles = StyleSheet.create({
    card: {
        padding: Spacing.md,
    },
    unreadCard: {
        borderColor: Colors.primarySoft,
        backgroundColor: Colors.primaryLight,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: Spacing.md,
    },
    iconWrap: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: Colors.white,
        alignItems: 'center',
        justifyContent: 'center',
    },
    textWrap: {
        flex: 1,
        gap: 3,
    },
    title: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.text,
    },
    body: {
        fontSize: 13,
        color: Colors.textSecondary,
        lineHeight: 18,
    },
    time: {
        fontSize: 11,
        color: Colors.textMuted,
        marginTop: 2,
    },
    unreadDot: {
        width: 9,
        height: 9,
        borderRadius: 5,
        backgroundColor: Colors.primary,
        marginTop: 4,
    },
});
