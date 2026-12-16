import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Card, EmptyState, ErrorState, Input, LoadingState, Screen, } from '../../components/ui';
import { Colors, Radius, Spacing } from '../../constants/theme';
import { confirmAction, showAlert } from '../../lib/confirm';
import { formatCurrency, formatTurnaroundDays, getFriendlyErrorMessage, SERVICE_CATEGORY_LABELS, } from '../../lib/format';
import { getServiceTurnaroundDays } from '../../lib/orderItems';
import { supabase } from '../../lib/supabase';
const CATEGORIES = [
    'wash_fold',
    'express',
    'dry_clean',
    'ironing',
    'specialty',
];
const UNITS = ['kg', 'item', 'load'];
export default function AdminServicesScreen() {
    const [services, setServices] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [busyId, setBusyId] = useState(null);
    const [errorMsg, setErrorMsg] = useState(null);
    const [feedback, setFeedback] = useState(null);
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [category, setCategory] = useState('wash_fold');
    const [pricingUnit, setPricingUnit] = useState('kg');
    const [priceText, setPriceText] = useState('');
    const [turnaroundDaysText, setTurnaroundDaysText] = useState('1');
    const [formError, setFormError] = useState(null);
    const [saving, setSaving] = useState(false);
    const loadServices = useCallback(async () => {
        try {
            setErrorMsg(null);
            const { data, error } = await supabase
                .from('services')
                .select('*')
                .order('name', { ascending: true });
            if (error)
                throw error;
            setServices(data ?? []);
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
        loadServices();
    }, [loadServices]);
    useFocusEffect(useCallback(() => {
        loadServices();
    }, [loadServices]));
    const openCreate = () => {
        setEditing(null);
        setName('');
        setDescription('');
        setCategory('wash_fold');
        setPricingUnit('kg');
        setPriceText('');
        setTurnaroundDaysText('1');
        setFormError(null);
        setModalOpen(true);
    };
    const openEdit = (svc) => {
        setEditing(svc);
        setName(svc.name);
        setDescription(svc.description);
        setCategory(svc.category);
        setPricingUnit(svc.pricing_unit);
        setPriceText(String(svc.price_per_unit));
        setTurnaroundDaysText(String(getServiceTurnaroundDays(svc)));
        setFormError(null);
        setModalOpen(true);
    };
    const handleSave = async () => {
        setFormError(null);
        setFeedback(null);
        const price = Number.parseFloat(priceText);
        const days = Number.parseInt(turnaroundDaysText, 10);
        if (name.trim().length < 2) {
            setFormError('Service name is required.');
            return;
        }
        if (!Number.isFinite(price) || price < 0) {
            setFormError('Enter a valid price (0 or greater).');
            return;
        }
        if (!Number.isFinite(days) || days <= 0) {
            setFormError('Turnaround days must be at least 1.');
            return;
        }
        setSaving(true);
        try {
            const payload = {
                name: name.trim(),
                description: description.trim(),
                category,
                pricing_unit: pricingUnit,
                price_per_unit: price,
                estimated_hours: days * 24,
                turnaround_days: days,
            };
            const saveWithFallback = async (fn) => {
                const res = await fn(payload);
                if (res.error && (res.error.code === 'PGRST204' || /turnaround_days/i.test(res.error.message || ''))) {
                    const { turnaround_days: _td, ...legacyPayload } = payload;
                    return await fn(legacyPayload);
                }
                return res;
            };
            if (editing) {
                const { error } = await saveWithFallback((p) => supabase.from('services').update(p).eq('id', editing.id));
                if (error)
                    throw error;
                setFeedback({ type: 'ok', text: `Updated "${payload.name}".` });
            }
            else {
                const { error } = await saveWithFallback((p) => supabase.from('services').insert(p));
                if (error)
                    throw error;
                setFeedback({ type: 'ok', text: `Added "${payload.name}".` });
            }
            setModalOpen(false);
            await loadServices();
        }
        catch (err) {
            setFormError(getFriendlyErrorMessage(err));
        }
        finally {
            setSaving(false);
        }
    };
    const handleToggleActive = async (svc) => {
        setFeedback(null);
        setBusyId(svc.id);
        const nextActive = !svc.is_active;
        const { error } = await supabase
            .from('services')
            .update({ is_active: nextActive })
            .eq('id', svc.id);
        setBusyId(null);
        if (error) {
            const msg = getFriendlyErrorMessage(error);
            setFeedback({ type: 'err', text: msg });
            showAlert('Error', msg);
            return;
        }
        setFeedback({
            type: 'ok',
            text: `"${svc.name}" is now ${nextActive ? 'Active' : 'Inactive'}.`,
        });
        await loadServices();
    };
    const handleDelete = (svc) => {
        confirmAction('Delete Service', `Delete "${svc.name}"? If it has existing bookings, deactivate it instead.`, async () => {
            setFeedback(null);
            setBusyId(svc.id);
            const { error } = await supabase.from('services').delete().eq('id', svc.id);
            setBusyId(null);
            if (error) {
                const msg = getFriendlyErrorMessage(error);
                setFeedback({ type: 'err', text: `${msg} You can deactivate it instead.` });
                showAlert('Cannot Delete', msg);
            }
            else {
                setFeedback({ type: 'ok', text: `Deleted "${svc.name}".` });
                await loadServices();
            }
        }, 'Delete');
    };
    if (loading)
        return <LoadingState message="Loading services..."/>;
    if (errorMsg && services.length === 0) {
        return (<ErrorState message={errorMsg} onRetry={() => {
                setLoading(true);
                loadServices();
            }}/>);
    }
    return (<Screen refreshing={refreshing} onRefresh={() => {
            setRefreshing(true);
            loadServices();
        }}>
      <Button title="Add New Service" icon="add-circle-outline" onPress={openCreate}/>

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

      {services.length === 0 ? (<EmptyState icon="shirt-outline" title="No services configured" subtitle="Add your first laundry service and price."/>) : (services.map((svc) => {
            const isBusy = busyId === svc.id;
            return (<Card key={svc.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.title}>{svc.name}</Text>
                <View style={[
                    styles.statusPill,
                    { backgroundColor: svc.is_active ? Colors.successBg : Colors.dangerBg },
                ]}>
                  <Text style={[
                    styles.statusText,
                    { color: svc.is_active ? Colors.success : Colors.danger },
                ]}>
                    {svc.is_active ? 'Active' : 'Inactive'}
                  </Text>
                </View>
              </View>
              <Text style={styles.desc}>{svc.description}</Text>
              <Text style={styles.meta}>
                {SERVICE_CATEGORY_LABELS[svc.category]} •{' '}
                {formatCurrency(svc.price_per_unit)} / {svc.pricing_unit} •{' '}
                {formatTurnaroundDays(getServiceTurnaroundDays(svc))} turnaround
              </Text>
              <View style={styles.actionsRow}>
                <Button title="Edit" variant="secondary" disabled={Boolean(busyId)} onPress={() => openEdit(svc)} style={styles.actionBtn}/>
                <Button title={svc.is_active ? 'Deactivate' : 'Activate'} variant="outline" loading={isBusy} disabled={Boolean(busyId)} onPress={() => handleToggleActive(svc)} style={styles.actionBtn}/>
                <Button title="Delete" variant="danger" disabled={Boolean(busyId)} onPress={() => handleDelete(svc)} style={styles.deleteBtn}/>
              </View>
            </Card>);
        }))}

      <Modal visible={modalOpen} animationType="slide" transparent>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalBackdrop}>
          <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>
                {editing ? 'Edit Service' : 'New Laundry Service'}
              </Text>

              {formError ? <Text style={styles.formError}>{formError}</Text> : null}

              <Input label="Service Name" value={name} onChangeText={setName}/>
              <Input label="Description" value={description} onChangeText={setDescription} multiline/>

              <Text style={styles.fieldLabel}>Category</Text>
              <View style={styles.chipsRow}>
                {CATEGORIES.map((c) => (<Pressable key={c} onPress={() => setCategory(c)} style={[styles.chip, category === c && styles.chipActive]}>
                    <Text style={[styles.chipText, category === c && styles.chipTextActive]}>
                      {SERVICE_CATEGORY_LABELS[c]}
                    </Text>
                  </Pressable>))}
              </View>

              <Text style={styles.fieldLabel}>Pricing Unit</Text>
              <View style={styles.chipsRow}>
                {UNITS.map((u) => (<Pressable key={u} onPress={() => setPricingUnit(u)} style={[styles.chip, pricingUnit === u && styles.chipActive]}>
                    <Text style={[styles.chipText, pricingUnit === u && styles.chipTextActive]}>
                      {u}
                    </Text>
                  </Pressable>))}
              </View>

              <View style={styles.twoCol}>
                <View style={{ flex: 1 }}>
                  <Input label="Price (₱)" keyboardType="decimal-pad" value={priceText} onChangeText={setPriceText}/>
                </View>
                <View style={{ flex: 1 }}>
                  <Input label="Turnaround Days" keyboardType="number-pad" value={turnaroundDaysText} onChangeText={setTurnaroundDaysText}/>
                </View>
              </View>

              <View style={styles.actionsRow}>
                <Button title="Cancel" variant="outline" onPress={() => setModalOpen(false)} style={styles.actionBtn}/>
                <Button title="Save" onPress={handleSave} loading={saving} style={styles.actionBtn}/>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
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
        gap: Spacing.xs,
    },
    rowBetween: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    title: {
        fontSize: 16,
        fontWeight: '700',
        color: Colors.text,
    },
    statusPill: {
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: Radius.pill,
    },
    statusText: {
        fontSize: 11,
        fontWeight: '700',
    },
    desc: {
        fontSize: 13,
        color: Colors.textSecondary,
    },
    meta: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.primary,
        marginTop: 2,
    },
    actionsRow: {
        flexDirection: 'row',
        gap: Spacing.sm,
        marginTop: Spacing.xs,
    },
    actionBtn: {
        flex: 1,
        paddingVertical: 10,
        paddingHorizontal: 8,
    },
    deleteBtn: {
        paddingVertical: 10,
        paddingHorizontal: 14,
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(15, 37, 64, 0.45)',
    },
    modalScroll: {
        flexGrow: 1,
        justifyContent: 'center',
        padding: Spacing.lg,
    },
    modalCard: {
        backgroundColor: Colors.surface,
        borderRadius: Radius.xl,
        padding: Spacing.lg,
        gap: Spacing.sm,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: Colors.text,
    },
    formError: {
        color: Colors.danger,
        fontSize: 13,
        fontWeight: '600',
    },
    fieldLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.text,
    },
    chipsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: Spacing.xs,
    },
    chip: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: Radius.pill,
        borderWidth: 1,
        borderColor: Colors.border,
        backgroundColor: Colors.surfaceMuted,
    },
    chipActive: {
        backgroundColor: Colors.primary,
        borderColor: Colors.primary,
    },
    chipText: {
        fontSize: 12,
        fontWeight: '600',
        color: Colors.textSecondary,
    },
    chipTextActive: {
        color: Colors.white,
    },
    twoCol: {
        flexDirection: 'row',
        gap: Spacing.sm,
    },
});
