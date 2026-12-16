import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient ||
    Constants.appOwnership === 'expo';

let cachedNotifications = null;
let handlerConfigured = false;

/**
 * Lazily load expo-notifications only on native development/production builds.
 * Loading it on Web or Android/iOS Expo Go (SDK 53+) emits unsupported warnings.
 */
function getNotificationsModule() {
    if (Platform.OS === 'web' || isExpoGo) {
        return null;
    }
    if (!cachedNotifications) {
        try {
            cachedNotifications = require('expo-notifications');
        }
        catch {
            return null;
        }
    }
    if (cachedNotifications && !handlerConfigured) {
        handlerConfigured = true;
        try {
            cachedNotifications.setNotificationHandler({
                handleNotification: async () => ({
                    shouldShowBanner: true,
                    shouldShowList: true,
                    shouldPlaySound: true,
                    shouldSetBadge: true,
                }),
            });
        }
        catch {
            // Ignore on runtimes where notification handler setup is unavailable
        }
    }
    return cachedNotifications;
}

export function addNotificationResponseListener(onTap) {
    const Notifications = getNotificationsModule();
    if (!Notifications || typeof onTap !== 'function') {
        return null;
    }
    try {
        return Notifications.addNotificationResponseReceivedListener(onTap);
    }
    catch {
        return null;
    }
}

export async function registerForPushNotificationsAsync() {
    const Notifications = getNotificationsModule();
    if (!Notifications || !Device.isDevice) {
        return null;
    }
    try {
        if (Platform.OS === 'android') {
            try {
                await Notifications.setNotificationChannelAsync('washgo-orders', {
                    name: 'Order Updates',
                    importance: Notifications.AndroidImportance.MAX,
                    vibrationPattern: [0, 250, 250, 250],
                    lightColor: '#2D66E3FF',
                });
            }
            catch {
                // Ignore channel setup errors in runtimes where channel manager is unavailable
            }
        }
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;
        if (existingStatus !== 'granted') {
            const { status } = await Notifications.requestPermissionsAsync();
            finalStatus = status;
        }
        if (finalStatus !== 'granted') {
            return null;
        }
        const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID ||
            Constants?.expoConfig?.extra?.eas?.projectId ||
            Constants?.easConfig?.projectId;
        const tokenResponse = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
        return tokenResponse.data;
    }
    catch {
        return null;
    }
}

export async function scheduleLocalOrderNotification(title, body, bookingId) {
    const Notifications = getNotificationsModule();
    if (!Notifications)
        return;
    try {
        await Notifications.scheduleNotificationAsync({
            content: {
                title,
                body,
                data: bookingId ? { bookingId } : undefined,
                sound: 'default',
            },
            trigger: null,
        });
    }
    catch {
        // Ignore if permissions were not granted
    }
}
