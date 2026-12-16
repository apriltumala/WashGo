import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { Pressable, Text } from 'react-native';
import { Colors } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';

export const unstable_settings = {
    anchor: 'index',
};

export default function AdminLayout() {
    const { signOut } = useAuth();
    return (<Tabs screenOptions={{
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
            title: 'Reports',
            tabBarLabel: 'Reports',
            tabBarIcon: ({ color, size }) => (<Ionicons name="bar-chart-outline" size={size} color={color}/>),
        }}/>
      <Tabs.Screen name="services" options={{
            title: 'Manage Services',
            tabBarLabel: 'Services',
            tabBarIcon: ({ color, size }) => (<Ionicons name="pricetags-outline" size={size} color={color}/>),
        }}/>
      <Tabs.Screen name="reviews" options={{
            title: 'Customer Reviews',
            tabBarLabel: 'Reviews',
            tabBarIcon: ({ color, size }) => (<Ionicons name="star-outline" size={size} color={color}/>),
        }}/>
      <Tabs.Screen name="users" options={{
            title: 'Manage Users',
            tabBarLabel: 'Users',
            tabBarIcon: ({ color, size }) => (<Ionicons name="people-outline" size={size} color={color}/>),
        }}/>
      <Tabs.Screen name="account" options={{
            title: 'Admin Account',
            tabBarLabel: 'Account',
            tabBarIcon: ({ color, size }) => (<Ionicons name="shield-checkmark-outline" size={size} color={color}/>),
        }}/>
    </Tabs>);
}
