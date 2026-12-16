import { Stack } from 'expo-router';
import React from 'react';
import { Colors } from '../../constants/theme';
export const unstable_settings = {
    anchor: 'login',
};
export default function AuthLayout() {
    return (<Stack screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: Colors.background },
        }}>
      <Stack.Screen name="login"/>
      <Stack.Screen name="register"/>
    </Stack>);
}
