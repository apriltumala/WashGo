import { Ionicons } from '@expo/vector-icons';
import { Tabs, useRouter } from 'expo-router';
import React from 'react';
import { Pressable } from 'react-native';
import { Colors } from '../../constants/theme';
import { OrderCartProvider } from '../../context/OrderCartContext';

export const unstable_settings = {
    anchor: 'index',
};

function BackButton() {
    const router = useRouter();
    return (<Pressable onPress={() => {
        if (router.canGoBack()) {
            router.back();
        }
        else {
            router.replace('/(customer)');
        }
    }} style={{ marginLeft: 14, padding: 4 }}>
      <Ionicons name="arrow-back" size={22} color={Colors.text}/>
    </Pressable>);
}

export default function CustomerLayout() {
    return (<OrderCartProvider>
      <Tabs backBehavior="initialRoute" screenOptions={{
            headerStyle: { backgroundColor: Colors.background },
            headerTitleStyle: { color: Colors.text, fontWeight: '700', fontSize: 17 },
            headerShadowVisible: false,
            tabBarActiveTintColor: Colors.primary,
            tabBarInactiveTintColor: Colors.textMuted,
            tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
            tabBarStyle: {
                backgroundColor: Colors.surface,
                borderTopColor: Colors.border,
                height: 64,
                paddingBottom: 8,
                paddingTop: 6,
            },
        }}>
        <Tabs.Screen name="index" options={{
            headerShown: false,
            title: 'WashGo',
            tabBarLabel: 'Home',
            tabBarIcon: ({ color, size, focused }) => (<Ionicons name={focused ? 'home' : 'home-outline'} size={size} color={color}/>),
        }}/>
        <Tabs.Screen name="services" options={{
            title: 'Select services',
            tabBarLabel: 'Services',
            tabBarIcon: ({ color, size, focused }) => (<Ionicons name={focused ? 'shirt' : 'shirt-outline'} size={size} color={color}/>),
        }}/>
        <Tabs.Screen name="orders" options={{
            title: 'My Orders',
            tabBarLabel: 'Orders',
            tabBarIcon: ({ color, size, focused }) => (<Ionicons name={focused ? 'bag-handle' : 'bag-handle-outline'} size={size} color={color}/>),
        }}/>
        <Tabs.Screen name="notifications" options={{
            title: 'Alerts',
            tabBarLabel: 'Alerts',
            tabBarIcon: ({ color, size, focused }) => (<Ionicons name={focused ? 'notifications' : 'notifications-outline'} size={size} color={color}/>),
        }}/>
        <Tabs.Screen name="profile" options={{
            title: 'Profile',
            tabBarLabel: 'Profile',
            tabBarIcon: ({ color, size, focused }) => (<Ionicons name={focused ? 'person' : 'person-outline'} size={size} color={color}/>),
        }}/>

        {/* Detail & flow screens hidden from tab bar */}
        <Tabs.Screen name="service/[id]" options={{
            href: null,
            title: 'Service Details',
            headerLeft: () => <BackButton />,
        }}/>
        <Tabs.Screen name="book" options={{
            href: null,
            title: 'Schedule pickup',
            headerLeft: () => <BackButton />,
        }}/>
        <Tabs.Screen name="booking-summary" options={{
            href: null,
            title: 'Confirm booking',
            headerLeft: () => <BackButton />,
        }}/>
        <Tabs.Screen name="order/[id]" options={{
            href: null,
            title: 'Track your order',
            headerLeft: () => <BackButton />,
        }}/>
        <Tabs.Screen name="review/[bookingId]" options={{
            href: null,
            title: 'Rate & Review',
            headerLeft: () => <BackButton />,
        }}/>
      </Tabs>
    </OrderCartProvider>);
}
