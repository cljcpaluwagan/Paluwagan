import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'com.eatmatebollima.client',
  appName: 'EatMate Bollima',
  webDir: 'dist-client',
  server: { androidScheme: 'https' },
  android: { backgroundColor: '#F26B1D' },
};
export default config;
