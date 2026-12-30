import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';

/** True only inside the iOS and Android apps. The web app keeps using browser features. */
export const isNative = Capacitor.isNativePlatform();

type Touch = 'light' | 'medium' | 'success' | 'warning';
const patterns: Record<Touch, number | number[]> = {
  light: 12,
  medium: 20,
  success: [30, 60, 30],
  warning: [200, 100, 200],
};
/** A short vibration. Silent where the device or browser has none, such as iPhone Safari. */
export function haptic(kind: Touch) {
  if (!isNative) {
    try {
      navigator.vibrate?.(patterns[kind]);
    } catch {
      /* Optional feedback only. */
    }
    return;
  }
  void import('@capacitor/haptics')
    .then(({ Haptics, ImpactStyle, NotificationType }) =>
      kind === 'light' || kind === 'medium'
        ? Haptics.impact({ style: kind === 'light' ? ImpactStyle.Light : ImpactStyle.Medium })
        : Haptics.notification({
            type: kind === 'success' ? NotificationType.Success : NotificationType.Warning,
          }),
    )
    .catch(() => {});
}

const REST_ALERT = 1;
let alerts = Promise.resolve();
/** Tell the user when rest ends, even with the phone locked. `null` cancels a pending alert. */
export function setRestAlert(alert: { at: number; next?: string } | null) {
  if (!isNative) return;
  // One at a time: a fast stop/start must not leave an outdated alert behind.
  alerts = alerts.then(async () => {
    try {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      await LocalNotifications.cancel({ notifications: [{ id: REST_ALERT }] });
      if (!alert || alert.at <= Date.now()) return;
      let { display } = await LocalNotifications.checkPermissions();
      if (display.startsWith('prompt'))
        ({ display } = await LocalNotifications.requestPermissions());
      if (display !== 'granted' || alert.at <= Date.now()) return;
      const android = Capacitor.getPlatform() === 'android';
      if (android)
        await LocalNotifications.createChannel({
          id: 'rest',
          name: 'Rest finished',
          importance: 5,
          vibration: true,
        });
      await LocalNotifications.schedule({
        notifications: [
          {
            id: REST_ALERT,
            title: 'Rest complete',
            body: alert.next ? `Next: ${alert.next}` : 'Ready for your next set.',
            channelId: 'rest',
            schedule: { at: new Date(alert.at), allowWhileIdle: true },
            // Without the exact-alarm permission, arrive slightly late rather than open Settings.
            isExactNotification:
              android &&
              (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted',
          },
        ],
      });
    } catch {
      /* The on-screen timer still shows the rest. */
    }
  });
}

/** Android can delay alerts by minutes unless the user allows exact timing for this app. */
export async function restAlertsMayBeLate() {
  if (Capacitor.getPlatform() !== 'android') return false;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm !== 'granted';
}
export async function allowExactRestAlerts() {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  return (await LocalNotifications.changeExactNotificationSetting()).exact_alarm === 'granted';
}

/** Hand a file to the system share sheet (Files, Drive, Mail…). */
export async function shareFile(file: File): Promise<'shared' | 'cancelled'> {
  const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share'),
  ]);
  const { uri } = await Filesystem.writeFile({
    path: file.name,
    data: await file.text(),
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
  });
  try {
    await Share.share({ title: file.name, files: [uri] });
    return 'shared';
  } catch (error) {
    if (/cancel/i.test((error as Error).message)) return 'cancelled';
    throw error;
  }
}

/** Reveal the app once its first screen is ready. */
export function appReady() {
  if (!isNative) return;
  void SystemBars.setStyle({ style: SystemBarsStyle.Dark }).catch(() => {});
  void import('@capacitor/splash-screen')
    .then(({ SplashScreen }) => SplashScreen.hide({ fadeOutDuration: 200 }))
    .catch(() => {});
}

/** Android back button: `handle` returns false when there is nowhere left to go back to. */
export function onBackButton(handle: () => boolean) {
  if (Capacitor.getPlatform() !== 'android') return () => {};
  const listener = import('@capacitor/app').then(({ App }) =>
    App.addListener('backButton', () => {
      const dialogs = document.querySelectorAll<HTMLDialogElement>('dialog[open]');
      if (dialogs.length)
        dialogs[dialogs.length - 1].dispatchEvent(new Event('cancel', { cancelable: true }));
      else if (!handle()) void App.minimizeApp();
    }),
  );
  return () => void listener.then((l) => l.remove()).catch(() => {});
}
