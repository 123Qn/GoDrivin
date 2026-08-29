import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { AuthProvider, useAuth } from '../context/AuthContext';

function NavigationGuard() {
  const { userToken, isLoading, isGuest } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    const inTabsGroup = segments[0] === '(tabs)';
    const isAuthenticated = !!userToken || isGuest;

    if (!isAuthenticated && inTabsGroup) {
      // Neither logged in nor browsing as guest, and trying to access a
      // protected route -> redirect to login.
      router.replace('/login');
    } else if (isAuthenticated && segments[0] === 'login') {
      // Already logged in OR already browsing as guest, and trying to
      // access the login page -> redirect to main app.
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

export default function RootLayout() {
  return (
    <AuthProvider>
      <NavigationGuard />
    </AuthProvider>
  );
}