import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { MealReminder } from '../types';

const isWeb = Platform.OS === 'web';

if (!isWeb) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function requestPermissions(): Promise<boolean> {
  if (isWeb) return false;
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export async function scheduleWeightNudge(): Promise<void> {
  if (isWeb) return;
  const granted = await requestPermissions();
  if (!granted) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Log your weight',
      body: 'Keep your progress insights accurate — log your weight today.',
      sound: true,
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 8 * 60 * 60 },
  });
}

export async function scheduleMealReminders(reminders: MealReminder[]): Promise<void> {
  if (isWeb) return;

  await Notifications.cancelAllScheduledNotificationsAsync();

  const enabled = reminders.filter((r) => r.enabled);
  if (enabled.length === 0) return;

  const granted = await requestPermissions();
  if (!granted) return;

  for (const reminder of enabled) {
    const [hour, minute] = reminder.time.split(':').map(Number);
    await Notifications.scheduleNotificationAsync({
      content: {
        title: reminder.name,
        body: "Don't forget to log your meal",
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
      },
    });
  }
}
