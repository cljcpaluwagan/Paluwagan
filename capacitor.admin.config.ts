import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'com.eatmatebollima.admin',
  appName: 'EatMate Admin',
  webDir: 'dist-admin',
  server: { androidScheme: 'https' },
  android: { backgroundColor: '#F26B1D' },
};
export default config;
