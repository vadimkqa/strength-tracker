import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Permanent once published to a store. Change it before the first upload, never after.
  appId: 'com.vadimkqa.strengthtrainer',
  appName: 'Strength Trainer',
  webDir: 'dist-native',
  backgroundColor: '#101114',
  ios: { contentInset: 'never' },
  plugins: {
    SplashScreen: {
      // The app hides it when ready; this is the fallback if it cannot start.
      launchAutoHide: true,
      launchShowDuration: 3000,
      backgroundColor: '#101114',
      showSpinner: false,
    },
    LocalNotifications: { smallIcon: 'ic_stat_rest', iconColor: '#A678FF' },
  },
};
export default config;
