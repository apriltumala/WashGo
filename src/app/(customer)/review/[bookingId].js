import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { RateOrderForm } from '../../../components/RateOrderForm';

export default function RateReviewScreen() {
    const { bookingId } = useLocalSearchParams();
    const targetBookingId = Array.isArray(bookingId) ? bookingId[0] : bookingId;
    const router = useRouter();
    return (<RateOrderForm bookingId={targetBookingId} onClose={() => router.replace({
            pathname: '/(customer)/order/[id]',
            params: { id: targetBookingId },
        })}/>);
}
