import '../global.css';
import { useEffect } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import {
  NavigationProvider,
  TaskRemovedBehavior,
} from '@googlemaps/react-native-navigation-sdk';

import { AuthProvider, useAuth } from '../context/AuthContext';
import { TripProvider } from '../context/TripContext';
import { GOOGLE_WEB_CLIENT_ID, GOOGLE_IOS_CLIENT_ID } from '../lib/googleAuthConfig';

// =============================================================================
// Google Sign-In setup (native only)
// =============================================================================
// webClientId is what Google puts in the ID token's "aud" (audience) claim.
// The backend MUST verify that "aud" matches this ID, otherwise a token issued
// to a different app could be used to log in here.
if (Platform.OS !== 'web' && GoogleSignin) {
  GoogleSignin.configure({
    webClientId: GOOGLE_WEB_CLIENT_ID,
    iosClientId: GOOGLE_IOS_CLIENT_ID,
  });
}

// =============================================================================
// Shared loading screen
// =============================================================================
function FullScreenLoader({ color }: { color: string }) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
      <ActivityIndicator size="large" color={color} />
    </View>
  );
}

// =============================================================================
// Navigation guard
// =============================================================================
// SECURITY: this guard has ONE job: keep signed-out users (who are not guests)
// out of the "(tabs)" group. Every screen can be opened by a deep link
// (godrivin://...), so this check must live here at the root, not in each screen.
function NavigationGuard() {
  const { userToken, isGuest, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return; // wait until the saved token has been verified

    const inTabs = segments[0] === '(tabs)';
    const canUseApp = !!userToken || isGuest;

    if (inTabs && !canUseApp) {
      router.replace('/login');
    }
  }, [userToken, isGuest, isLoading, segments]);

  // Don't render any screen until we know whether the user is signed in,
  if (isLoading) {
    return <FullScreenLoader color="#4285F4" />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="login" />
      <Stack.Screen name="(tabs)" />
    </Stack>
  );
}

// =============================================================================
// Root layout
// =============================================================================
export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    CenturyGothic: require('../assets/fonts/centurygothic.ttf'),
    'CenturyGothic-Bold': require('../assets/fonts/centurygothic_bold.ttf'),
  });

  if (!fontsLoaded) {
    return <FullScreenLoader color="#13456D" />;
  }

  return (
    <SafeAreaProvider>
      <NavigationProvider
        termsAndConditionsDialogOptions={{
          title: 'Terms and Conditions',
          companyName: 'Go Drivin',
          showOnlyDisclaimer: false,
          uiParams: {
            backgroundColor: '#FFFFFF',
            titleColor: 'rgba(18,54,93,1)',
          },
        }}
        taskRemovedBehavior={TaskRemovedBehavior.CONTINUE_SERVICE}
      >
        {/* TripProvider wraps AuthProvider because logout() calls resetTrip() */}
        <TripProvider>
          <AuthProvider>
            <NavigationGuard />
          </AuthProvider>
        </TripProvider>
      </NavigationProvider>
    </SafeAreaProvider>
  );
}