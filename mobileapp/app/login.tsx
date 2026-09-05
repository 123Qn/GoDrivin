import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, Alert, Platform, ImageBackground, Image } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import Constants from 'expo-constants';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { useAuth } from '../context/AuthContext';

WebBrowser.maybeCompleteAuthSession();
//I will move to .env later now just hardcoding for testing.
const WEB_CLIENT_ID = 'REMOVED';
const IOS_CLIENT_ID = 'REMOVED';

const getDjangoApiUrl = () => {
  if (Platform.OS === 'web') {
    return 'http://localhost:8000/auth/google/idtoken/'; // We will used this for local when deploy change to our registered domain.
  }

  // Try to get the Metro/dev-server host so both platforms can reach
  // the Django server running on the same machine as the bundler.
  const debuggerHost =
    Constants.expoConfig?.hostUri ||
    Constants.expoGoConfig?.debuggerHost ||
    Constants.manifest2?.extra?.expoGo?.debuggerHost;

  const localhostIp = debuggerHost ? debuggerHost.split(':')[0] : null;

  if (localhostIp) {
    return `http://${localhostIp}:8000/auth/google/idtoken/`;
  }

  // Fallback when hostUri isn't available.
  if (Platform.OS === 'ios') {
    // iOS Simulator shares the Mac's network directly.
    return 'http://localhost:8000/auth/google/idtoken/';
  }

  // Android emulator fallback (10.0.2.2 maps to the host machine's localhost).
  return 'http://10.0.2.2:8000/auth/google/idtoken/';
};
const DJANGO_API_URL = getDjangoApiUrl();

//===============================
// Login Logic
//===============================
export default function LoginScreen() {
  const { setToken, continueAsGuest } = useAuth();
  const [isSigningIn, setIsSigningIn] = useState(false);

  // Helper to only toggle the white overlay on iOS
  const stopIosOverlay = () => {
    if (Platform.OS === 'ios') {
      setIsSigningIn(false);
    }
  };

  useEffect(() => {
    if (Platform.OS !== 'web' && GoogleSignin) {
      GoogleSignin.configure({
        webClientId: WEB_CLIENT_ID,
        iosClientId: IOS_CLIENT_ID,
      });
    }
  }, []);

  // ==========================================
  // WEB FLOW: Using expo-auth-session
  // ==========================================
  const webRedirectUri = Platform.OS === 'web' ? window.location.origin : 'http://localhost:8081';

  const [webRequest, webResponse, webPromptAsync] = Google.useAuthRequest({
    clientId: WEB_CLIENT_ID,
    webClientId: WEB_CLIENT_ID,
    redirectUri: webRedirectUri,
    scopes: ['profile', 'email'],
    extraParams: { prompt: 'select_account' },
  });

  useEffect(() => {
    if (Platform.OS !== 'web')
      return;
    if (window.location.hash) {
      const params = new URLSearchParams(window.location.hash.replace('#', '?'));
      const idToken = params.get('id_token');
      const accessToken = params.get('access_token');
      const googleToken = idToken || accessToken;
      if (googleToken) {
        window.history.replaceState({}, document.title, window.location.pathname);
        sendTokenToDjango(googleToken);
        return;
      }
    }

    if (webResponse?.type === 'success') {
      console.log('Web response authentication:', webResponse.authentication);
      const { access_token, id_token } = webResponse.authentication || {};
      const googleToken = id_token || access_token;
      if (googleToken) sendTokenToDjango(googleToken);
    } else if (webResponse?.type === 'error') {
      console.error('Google OAuth Error:', webResponse.error);
    }
  }, [webResponse]);

  // ==========================================
  // SEND TOKEN TO DJANGO BACKEND
  // ==========================================
  const sendTokenToDjango = async (googleToken: string) => {
    try {
      console.log('>>> Sending token to:', DJANGO_API_URL);

      const apiResponse = await fetch(DJANGO_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id_token: googleToken }),
      });

      const data = await apiResponse.json();

      if (apiResponse.ok) {
        const sessionToken = data.key || data.access_token;
        setToken(sessionToken);
      } else {
        Alert.alert('Failed', 'Authentication with server failed', [
          { text: 'OK', onPress: stopIosOverlay },
        ]);
        console.error('Django Error Response:', data);
      }
    } catch (error) {
      Alert.alert('Connection Error', 'Cannot connect to Django server', [
        { text: 'OK', onPress: stopIosOverlay },
      ]);
      console.error('Connection Error:', error);
    }
  };

  // ==========================================
  // NATIVE FLOW (Android/iOS): native Google Sign-In SDK
  // Only the package name + SHA-1 need to be correctly configured in the Android Client on Google Cloud Console.
  // ==========================================
  const handleNativeLogin = async () => {
    if (!GoogleSignin) {
      console.error(
        'GoogleSignin module is unavailable - native module is not linked correctly. Rebuild the app.'
      );
      Alert.alert(
        'Configuration Error',
        'App is not built correctly with Google Sign-In. Please rebuild (npx expo run:android).',
        [{ text: 'OK', onPress: stopIosOverlay }]
      );
      return;
    }

    // On iOS, show a white overlay behind the system sheet so Apple's
    // translucent Google Sign-In popup stands out clearly against it,
    // instead of blending with our dark background image. The overlay
    // stays up until the user dismisses any resulting alert.
    if (Platform.OS === 'ios') {
      setIsSigningIn(true);
    }

    try {
      await GoogleSignin.hasPlayServices();

      await GoogleSignin.signIn();

      // Django backend verifies the idToken (JWT) directly using Google's
      const tokens = await GoogleSignin.getTokens();
      const idToken = tokens?.idToken;

      if (!idToken) {
        console.error('ID token not found in response:', tokens);
        Alert.alert('Login Error', 'Cannot retrieve token from Google', [
          { text: 'OK', onPress: stopIosOverlay },
        ]);
        return;
      }
      // Send the ID token to Django backend for verification and session creation
      await sendTokenToDjango(idToken);
      // Success path: no alert shown, so clear the overlay immediately
      stopIosOverlay();
    } catch (error: any) {
      if (error?.code === statusCodes.SIGN_IN_CANCELLED) {
        Alert.alert(
          'Sign-In Cancelled',
          'You cancelled the Google Sign-In process.',
          [{ text: 'OK', onPress: stopIosOverlay }]
        );
        return;
      }

      if (error?.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        Alert.alert('Login Error', 'Device is missing Google Play Services', [
          { text: 'OK', onPress: stopIosOverlay },
        ]);
        return;
      }

      console.error('Google Sign-In error:', error);
      Alert.alert(
        'Login Cancelled',
        'You cancelled the login process or an error occurred. Please try again.',
        [{ text: 'OK', onPress: stopIosOverlay }]
      );
    }
  };

  // ==========================================
  // HANDLE LOGIN BUTTON PRESS
  // ==========================================
  const handleLogin = async () => {
    if (Platform.OS === 'web') {
      if (webRequest?.url) {
        window.location.href = webRequest.url;
      } else {
        await webPromptAsync();
      }
      return;
    }

    await handleNativeLogin();
  };

  const isRequestReady = Platform.OS === 'web' ? !!webRequest : true;

  return (
    <ImageBackground
      style={styles.container}
      source={require('../assets/images/godrivinLogin.jpg')}
      resizeMode="cover"
    >
      <View style={styles.overlay} />

      {/* White overlay shown only on iOS while the Google Sign-In flow is
          active (including any resulting alert), so Apple's translucent
          popup contrasts against a light background instead of our dark
          hero image. */}
      {Platform.OS === 'ios' && isSigningIn && (
        <View style={styles.signInOverlay} pointerEvents="none" />
      )}

      <View style={styles.header}>
        <Image
          source={require('../assets/images/godrivinLogo.jpg')}
          style={styles.logoImage}
          resizeMode="contain"
        />
      </View>

      <View style={styles.topContent}>
        <Text style={styles.tagline}>Inspirational Self-Drive Journeys</Text>
      </View>

      <View style={styles.bottomCard}>
        <Text style={styles.thirdPartyLabel}>Login With Third-Party Account</Text>

        <TouchableOpacity
          disabled={!isRequestReady}
          style={[styles.googleIconButton, !isRequestReady && styles.disabledButton]}
          onPress={handleLogin}
        >
          <MaterialCommunityIcons name="google" size={28} color="#EA4335" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.guestButton} onPress={continueAsGuest}>
          <Text style={styles.guestButtonText}>Continue As Guest</Text>
        </TouchableOpacity>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.15)',
  },
  signInOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.92)',
    zIndex: 10,
  },
  header: {
    paddingTop: 50,
    alignItems: 'center',
  },
  topContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  logoImage: {
    top: 150,
    width: 130,
    height: 130,
  },
  tagline: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  bottomCard: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 24,
    paddingBottom: 40,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  thirdPartyLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#222',
    marginBottom: 16,
  },
  googleIconButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  disabledButton: {
    opacity: 0.5,
  },
  guestButton: {
    backgroundColor: '#F4B400',
    paddingVertical: 14,
    paddingHorizontal: 40,
    borderRadius: 24,
    width: '100%',
    alignItems: 'center',
  },
  guestButtonText: {
    color: '#222',
    fontSize: 16,
    fontWeight: 'bold',
  },
});