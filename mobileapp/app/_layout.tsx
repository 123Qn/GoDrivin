import '../global.css';
import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { ActivityIndicator, Platform, View } from 'react-native';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { GoogleSignin } from '@react-native-google-signin/google-signin';

function NavigationGuard() {
  const { userToken, isLoading, isGuest } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    const inTabsGroup = segments[0] === '(tabs)';
    const isAuthenticated = !!userToken || isGuest;

    if (!isAuthenticated && inTabsGroup) {
      router.replace('/login');
    } else if (!!userToken && segments[0] === 'login') {
      // Only auto-redirect to tabs when there's a real token (real login).
      // Guests are allowed to visit /login manually (e.g. to upgrade
      // from guest mode to a real account) without being bounced back.
      router.replace('/(tabs)');
    }
  }, [userToken, isGuest, segments, isLoading]);

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#4285F4" />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="login" />
      <Stack.Screen name="(tabs)" />
    </Stack>
  );
}
const WEB_CLIENT_ID = 'REMOVED';
const IOS_CLIENT_ID = 'REMOVED';

// Configure Google Sign-In for both web and native platforms
if (Platform.OS !== 'web' && GoogleSignin) {
  GoogleSignin.configure({
    webClientId: WEB_CLIENT_ID,
    iosClientId: IOS_CLIENT_ID,
  });
}
export default function RootLayout() {
  return (
    <AuthProvider>
      <NavigationGuard />
    </AuthProvider>
  );
}