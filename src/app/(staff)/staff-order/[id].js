import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { StaffOrderManager } from '../../../components/StaffOrderManager';

export default function StaffOrderDetailScreen() {
    const { id } = useLocalSearchParams();
    const orderId = Array.isArray(id) ? id[0] : id;
    const router = useRouter();
    return (<StaffOrderManager orderId={orderId} onBackToOrders={() => router.replace('/(staff)/bookings')}/>);
}
