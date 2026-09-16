import '../global.css';
import { useEffect } from 'react';
import { Stack, useRouter, useSegments, useGlobalSearchParams } from 'expo-router';
import { ActivityIndicator, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { TripProvider } from '../context/TripContext';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { GOOGLE_WEB_CLIENT_ID, GOOGLE_IOS_CLIENT_ID } from '../lib/googleAuthConfig';

import {
  NavigationProvider,
  TaskRemovedBehavior,
} from '@googlemaps/react-native-navigation-sdk';


function NavigationGuard() {
  const { userToken, isLoading, isGuest } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  const { redirect } = useGlobalSearchParams<{ redirect?: string }>();

  useEffect(() => {
    if (isLoading) return;

    const inTabsGroup = segments[0] === '(tabs)';
    const isAuthenticated = !!userToken || isGuest;

    if (!isAuthenticated && inTabsGroup) {
      router.replace({ pathname: '/login', params: {} });
    } else if (!!userToken && segments[0] === 'login') {
      if (redirect) {
        router.replace(redirect);
      } else {
        router.replace('/(tabs)');
      }
    }
  }, [userToken, isGuest, segments, isLoading, redirect]);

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

// Configure Google Sign-In for both web and native platforms
if (Platform.OS !== 'web' && GoogleSignin) {
  GoogleSignin.configure({
    webClientId: GOOGLE_WEB_CLIENT_ID,
    iosClientId: GOOGLE_IOS_CLIENT_ID,
  });
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    'CenturyGothic': require('../assets/fonts/centurygothic.ttf'),
    'CenturyGothic-Bold': require('../assets/fonts/centurygothic_bold.ttf'),
  });

  if (!fontsLoaded) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#13456D" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <NavigationProvider
        termsAndConditionsDialogOptions={{
          title: 'Terms and Conditions',
          companyName: 'Your Company Name',
          showOnlyDisclaimer: false,
          uiParams: {
            backgroundColor: '#FFFFFF',
            titleColor: 'rgba(18,54,93,1)',
          },
        }}
        taskRemovedBehavior={TaskRemovedBehavior.CONTINUE_SERVICE}
      >

        <TripProvider>
          <AuthProvider>
            <NavigationGuard />
          </AuthProvider>
        </TripProvider>
        
      </NavigationProvider>
    </SafeAreaProvider>
  );
}