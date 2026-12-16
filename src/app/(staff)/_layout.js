import { Ionicons } from '@expo/vector-icons';
import { Tabs, useRouter } from 'expo-router';
import React from 'react';
import { Pressable, Text } from 'react-native';
import { Colors } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';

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
            router.replace('/(staff)/bookings');
        }
    }} style={{ marginLeft: 14, padding: 4 }}>
      <Ionicons name="arrow-back" size={22} color={Colors.text}/>
    </Pressable>);
}

export default function StaffLayout() {
    const { signOut } = useAuth();
    return (<Tabs backBehavior="initialRoute" screenOptions={{
            headerStyle: { backgroundColor: Colors.surface },
            headerTitleStyle: { color: Colors.text, fontWeight: '700' },
            headerShadowVisible: false,
            headerRight: () => (<Pressable onPress={signOut} style={{ flexDirection: 'row', alignItems: 'center', marginRight: 14, gap: 4 }}>
            <Ionicons name="log-out-outline" size={18} color={Colors.primary}/>
            <Text style={{ color: Colors.primary, fontWeight: '700', fontSize: 13 }}>
              Sign Out
            </Text>
          </Pressable>),
            tabBarActiveTintColor: Colors.primary,
            tabBarInactiveTintColor: Colors.textMuted,
            tabBarStyle: {
                backgroundColor: Colors.surface,
                borderTopColor: Colors.border,
                height: 62,
                paddingBottom: 8,
                paddingTop: 6,
            },
        }}>
      <Tabs.Screen name="index" options={{
            title: 'Staff Dashboard',
            tabBarLabel: 'Dashboard',
            tabBarIcon: ({ color, size }) => (<Ionicons name="grid-outline" size={size} color={color}/>),
        }}/>
      <Tabs.Screen name="bookings" options={{
            title: 'Customer Laundry Orders',
            tabBarLabel: 'Orders',
            tabBarIcon: ({ color, size }) => (<Ionicons name="list-outline" size={size} color={color}/>),
        }}/>
      <Tabs.Screen name="staff-order/[id]" options={{
            href: null,
            title: 'Manage Order',
            headerLeft: () => <BackButton />,
        }}/>
    </Tabs>);
}
