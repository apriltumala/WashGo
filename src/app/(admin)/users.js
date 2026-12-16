import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Card, EmptyState, ErrorState, Input, LoadingState, Screen, } from '../../components/ui';
import { Colors, Radius, Spacing } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { confirmAction, showAlert } from '../../lib/confirm';
import { getFriendlyErrorMessage } from '../../lib/format';
import { formatMobileDisplay } from '../../lib/phone';
import { supabase } from '../../lib/supabase';
const ROLES = ['customer', 'staff', 'admin'];
export default function AdminUsersScreen() {
    const router = useRouter();
    const { profile: currentAdmin } = useAuth();
    const [users, setUsers] = useState([]);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState(null);
    const [feedback, setFeedback] = useState(null);
    const [busyId, setBusyId] = useState(null);
    const loadUsers = useCallback(async () => {
        try {
            setErrorMsg(null);
            const { data, error } = await supabase
                .from('users')
                .select('*')
                .order('created_at', { ascending: false });
            if (error)
                throw error;
            setUsers(data ?? []);
        }
        catch (err) {
            setErrorMsg(getFriendlyErrorMessage(err));
        }
        finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);
    useEffect(() => {
        loadUsers();
    }, [loadUsers]);
    useFocusEffect(useCallback(() => {
        loadUsers();
    }, [loadUsers]));
    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q)
            return users;
        return users.filter((u) => (u.full_name ?? '').toLowerCase().includes(q) ||
            (u.phone ?? '').toLowerCase().includes(q) ||
            (u.email ?? '').toLowerCase().includes(q) ||
            (u.role ?? '').toLowerCase().includes(q));
    }, [users, search]);
    const handleChangeRole = (target, nextRole) => {
        if (target.role === nextRole)
            return;
        if (target.id === currentAdmin?.id) {
            showAlert('Action Blocked', 'You cannot change your own admin role.');
            return;
        }
        confirmAction('Change User Role', `Set ${target.full_name || formatMobileDisplay(target.phone, target.email)} to ${nextRole.toUpperCase()}?`, async () => {
            setFeedback(null);
            setBusyId(target.id);
            const { error } = await supabase
                .from('users')
                .update({ role: nextRole })
                .eq('id', target.id);
            setBusyId(null);
            if (error) {
                const msg = getFriendlyErrorMessage(error);
                setFeedback({ type: 'err', text: msg });
                showAlert('Error', msg);
            }
            else {
                setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, role: nextRole } : u)));
                setFeedback({
                    type: 'ok',
                    text: `${target.full_name || 'User'} is now ${nextRole.toUpperCase()}.`,
                });
            }
        }, 'Confirm');
    };
    const handleDeleteUser = (target) => {
        if (target.id === currentAdmin?.id) {
            showAlert('Action Blocked', 'You cannot delete your own admin account.');
            return;
        }
        if (target.role !== 'customer' && target.role !== 'staff') {
            showAlert('Action Blocked', 'Only customer and staff accounts can be deleted.');
            return;
        }
        confirmAction('Delete Account', `Permanently delete ${target.full_name || formatMobileDisplay(target.phone, target.email)} (${target.role})? This cannot be undone.`, async () => {
            setFeedback(null);
            setBusyId(target.id);
            const { error } = await supabase.rpc('admin_delete_user', {
                target_user_id: target.id,
            });
            setBusyId(null);
            if (error) {
                const msg = getFriendlyErrorMessage(error);
                setFeedback({ type: 'err', text: msg });
                showAlert('Error', msg);
            }
            else {
                setUsers((prev) => prev.filter((u) => u.id !== target.id));
                setFeedback({
                    type: 'ok',
                    text: `Deleted ${target.full_name || 'user'} (${target.role}).`,
                });
            }
        }, 'Delete');
    };
    if (loading)
        return <LoadingState message="Loading users..."/>;
    if (errorMsg && users.length === 0) {
        return (<ErrorState message={errorMsg} onRetry={() => {
                setLoading(true);
                loadUsers();
            }}/>);
    }
    return (<Screen refreshing={refreshing} onRefresh={() => {
            setRefreshing(true);
            loadUsers();
        }}>
      <Input placeholder="Search users by name, mobile, or role..." value={search} onChangeText={setSearch}/>

      {feedback ? (<View style={[
                styles.banner,
                feedback.type === 'ok' ? styles.bannerOk : styles.bannerErr,
            ]}>
          <Ionicons name={feedback.type === 'ok' ? 'checkmark-circle' : 'alert-circle'} size={18} color={feedback.type === 'ok' ? Colors.success : Colors.danger}/>
          <Text style={[
                styles.bannerText,
                feedback.type === 'ok' ? styles.bannerTextOk : styles.bannerTextErr,
            ]}>
            {feedback.text}
          </Text>
        </View>) : null}

      {filtered.length === 0 ? (<EmptyState icon="people-outline" title="No users found" subtitle="Try clearing your search query."/>) : (filtered.map((u) => {
            const isBusy = busyId === u.id;
            return (<Card key={u.id} style={styles.card}>
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{u.full_name || 'Unnamed User'}</Text>
                <Text style={styles.email}>{formatMobileDisplay(u.phone, u.email)}</Text>
              </View>
              <View style={styles.rolePill}>
                <Text style={styles.rolePillText}>{u.role.toUpperCase()}</Text>
              </View>
            </View>

            <View style={styles.roleRow}>
              {ROLES.map((r) => {
                    const active = u.role === r;
                    return (<Pressable key={r} disabled={Boolean(busyId)} onPress={() => handleChangeRole(u, r)} style={[styles.roleBtn, active && styles.roleBtnActive]}>
                    <Text style={[styles.roleBtnText, active && styles.roleBtnTextActive]}>
                      {r}
                    </Text>
                  </Pressable>);
                })}
            </View>

            {(u.role === 'customer' || u.role === 'staff') && u.id !== currentAdmin?.id ? (<Button title="Delete Account" variant="danger" icon="trash-outline" loading={isBusy} disabled={Boolean(busyId)} onPress={() => handleDeleteUser(u)} style={styles.deleteBtn}/>) : null}
            {u.id === currentAdmin?.id ? (<Button title="Change Password" variant="secondary" icon="key-outline" onPress={() => router.push('/(admin)/account')} style={styles.deleteBtn}/>) : null}
          </Card>);
        }))}
    </Screen>);
}
const styles = StyleSheet.create({
    banner: {
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: Radius.md,
        padding: Spacing.md,
        gap: Spacing.sm,
    },
    bannerOk: {
        backgroundColor: Colors.successBg,
    },
    bannerErr: {
        backgroundColor: Colors.dangerBg,
    },
    bannerText: {
        flex: 1,
        fontSize: 13,
        fontWeight: '600',
    },
    bannerTextOk: {
        color: Colors.success,
    },
    bannerTextErr: {
        color: Colors.danger,
    },
    card: {
        gap: Spacing.md,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.sm,
    },
    name: {
        fontSize: 16,
        fontWeight: '700',
        color: Colors.text,
    },
    email: {
        fontSize: 13,
        color: Colors.textSecondary,
    },
    rolePill: {
        backgroundColor: Colors.primaryLight,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: Radius.pill,
    },
    rolePillText: {
        fontSize: 11,
        fontWeight: '800',
        color: Colors.primary,
    },
    roleRow: {
        flexDirection: 'row',
        gap: Spacing.sm,
    },
    roleBtn: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: Radius.md,
        borderWidth: 1,
        borderColor: Colors.border,
        backgroundColor: Colors.surfaceMuted,
        alignItems: 'center',
    },
    roleBtnActive: {
        backgroundColor: Colors.primary,
        borderColor: Colors.primary,
    },
    roleBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.textSecondary,
        textTransform: 'capitalize',
    },
    roleBtnTextActive: {
        color: Colors.white,
    },
    deleteBtn: {
        paddingVertical: 10,
    },
});
