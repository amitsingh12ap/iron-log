import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { supabase } from "./supabase";

// Configure how notifications appear while app is foregrounded
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

/**
 * Request permission and register Expo push token.
 * Token is saved to Supabase for server-side delivery.
 */
export async function registerForPushNotifications(): Promise<string | null> {
  if (!Device.isDevice) {
    console.log("Push notifications require a physical device");
    return null;
  }

  // Check/request permission
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
    console.log("Push notification permission denied");
    return null;
  }

  // Android notification channel
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Iron Log",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#C8FF00",
    });
    await Notifications.setNotificationChannelAsync("workouts", {
      name: "Workout Reminders",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }

  // Get Expo push token
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;

  // Save to Supabase
  const { data: { user } } = await supabase.auth.getUser();
  if (user && token) {
    await supabase.from("push_tokens").upsert(
      { user_id: user.id, token, platform: Platform.OS },
      { onConflict: "user_id,token" }
    );
  }

  return token;
}

/**
 * Schedule a local workout reminder.
 * Call this when user sets their workout days preference.
 */
export async function scheduleWorkoutReminder(hour = 8, minute = 0) {
  // Cancel existing reminders first
  await Notifications.cancelAllScheduledNotificationsAsync();

  await Notifications.scheduleNotificationAsync({
    content: {
      title: "⚡ Time to train!",
      body: "Your workout is waiting. Don't break the streak.",
      data: { type: "workout_reminder" },
      sound: true,
    },
    trigger: {
      hour,
      minute,
      repeats: true,
    },
  });
}

/** Listen for notification taps and route accordingly */
export function useNotificationListener(onNotification: (data: Record<string, unknown>) => void) {
  return Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data as Record<string, unknown>;
    onNotification(data);
  });
}
