export default {
  expo: {
    name: 'AgriNexis',
    slug: 'agrinexis',
    version: '1.0.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'light',
    splash: {
      image: './assets/icon.png',
      resizeMode: 'contain',
      backgroundColor: '#f0fdf4',
    },
    ios: {
      supportsTablet: true,
    },
    android: {
      package: 'com.agrinexis.mobile',
      usesCleartextTraffic: true,
      adaptiveIcon: {
        backgroundColor: '#00a36c',
        foregroundImage: './assets/android-icon-foreground.png',
      },
    },
    web: {
      favicon: './assets/favicon.png',
    },
    extra: {
      // Keep in sync with scripts/ports.config.mjs (Metro 8002, API 8003)
      metroPort: 8002,
      apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:8003',
      webBaseUrl: process.env.EXPO_PUBLIC_WEB_BASE_URL ?? '',
    },
    plugins: [
      'expo-font',
      [
        'expo-image-picker',
        {
          photosPermission: 'Allow AgriNexis to select a community post image.',
          cameraPermission: 'Allow AgriNexis to take a community post photo.',
        },
      ],
    ],
  },
}
