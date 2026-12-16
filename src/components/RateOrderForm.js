import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Colors, Radius, Spacing } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { getFriendlyErrorMessage } from '../lib/format';
import { fetchOrderWithItems } from '../lib/orderItems';
import { supabase } from '../lib/supabase';
import { Button, Card, ErrorState, Input, LoadingState, Screen } from './ui';

export function RateOrderForm({ bookingId, onSubmitted, onClose }) {
    const { profile } = useAuth();
    const [booking, setBooking] = useState(null);
    const [existingReview, setExistingReview] = useState(null);
    const [rating, setRating] = useState(5);
    const [comment, setComment] = useState('');
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState(null);

    const loadBooking = useCallback(async () => {
        if (!bookingId) {
            setLoading(false);
            return;
        }
        try {
            setErrorMsg(null);
            const [loadedBooking, reviewRes] = await Promise.all([
                fetchOrderWithItems(bookingId, false),
                supabase
                    .from('reviews')
                    .select('*')
                    .eq('booking_id', bookingId)
                    .maybeSingle(),
            ]);
            setBooking(loadedBooking);
            setExistingReview(reviewRes.data ?? null);
        }
        catch (err) {
            setErrorMsg(getFriendlyErrorMessage(err));
        }
        finally {
            setLoading(false);
        }
    }, [bookingId]);

    useEffect(() => {
        setLoading(true);
        setRating(5);
        setComment('');
        setErrorMsg(null);
        loadBooking();
    }, [loadBooking]);

    useFocusEffect(useCallback(() => {
        loadBooking();
    }, [loadBooking]));

    const handleSubmit = async () => {
        if (!booking || !profile?.id)
            return;
        setErrorMsg(null);
        setSubmitting(true);
        try {
            const payload = {
                booking_id: booking.id,
                customer_id: profile.id,
                service_id: booking.service_id,
                rating,
                comment: comment.trim() || null,
            };
            const { data, error } = await supabase
                .from('reviews')
                .insert(payload)
                .select('*')
                .single();
            if (error)
                throw error;
            setExistingReview(data ?? payload);
            onSubmitted?.(data ?? payload);
        }
        catch (err) {
            setErrorMsg(getFriendlyErrorMessage(err));
        }
        finally {
            setSubmitting(false);
        }
    };

    if (loading)
        return <LoadingState message="Loading order..."/>;

    if (!booking) {
        return (<Screen>
        <ErrorState message={errorMsg || 'Order not found.'} onRetry={() => {
                setLoading(true);
                loadBooking();
            }}/>
        {onClose ? <Button title="Back to Orders" variant="outline" onPress={onClose}/> : null}
      </Screen>);
    }

    if (existingReview) {
        return (<Screen>
        <Card style={styles.card}>
          <View style={styles.doneHeader}>
            <Ionicons name="checkmark-circle" size={24} color={Colors.success}/>
            <Text style={styles.orderCode}>Order #{booking.order_code}</Text>
          </View>
          <Text style={styles.title}>
            Thank you! Reviewed ({existingReview.rating}/5 ★)
          </Text>
          {existingReview.comment ? (<Text style={styles.subtitle}>{existingReview.comment}</Text>) : null}
          {onClose ? <Button title="Done" onPress={onClose}/> : null}
        </Card>
      </Screen>);
    }

    return (<Screen>
      <Card style={styles.card}>
        <Text style={styles.orderCode}>Order #{booking.order_code}</Text>
        <Text style={styles.title}>
          How was your {booking.itemsTitle || booking.service_name}?
        </Text>
        <Text style={styles.subtitle}>Tap a star to rate your laundry experience</Text>

        <View style={styles.starsRow}>
          {[1, 2, 3, 4, 5].map((star) => (<Pressable key={star} onPress={() => setRating(star)} style={styles.starBtn}>
              <Ionicons name={star <= rating ? 'star' : 'star-outline'} size={36} color={star <= rating ? Colors.warning : Colors.border}/>
            </Pressable>))}
        </View>

        <Input label="Review Comment (Optional)" placeholder="Clothes came back fresh, neatly folded, and ready on time!" multiline numberOfLines={4} value={comment} onChangeText={setComment} style={styles.textArea}/>

        {errorMsg ? (<View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{errorMsg}</Text>
          </View>) : null}

        <Button title="Submit Review" icon="send-outline" loading={submitting} onPress={handleSubmit}/>
      </Card>
    </Screen>);
}

const styles = StyleSheet.create({
    card: {
        gap: Spacing.md,
    },
    doneHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.xs,
    },
    orderCode: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.primary,
    },
    title: {
        fontSize: 20,
        fontWeight: '800',
        color: Colors.text,
    },
    subtitle: {
        fontSize: 13,
        color: Colors.textSecondary,
    },
    starsRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: Spacing.md,
        paddingVertical: Spacing.sm,
    },
    starBtn: {
        padding: 4,
    },
    textArea: {
        minHeight: 96,
        textAlignVertical: 'top',
    },
    errorBanner: {
        backgroundColor: Colors.dangerBg,
        borderRadius: Radius.md,
        padding: Spacing.md,
    },
    errorBannerText: {
        color: Colors.danger,
        fontSize: 13,
        fontWeight: '600',
    },
});
