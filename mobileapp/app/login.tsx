import React, { useEffect } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, Alert, Platform } from 'react-native';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import Constants from 'expo-constants';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { useAuth } from '../context/AuthContext';

WebBrowser.maybeCompleteAuthSession();

const WEB_CLIENT_ID = 'REMOVED';

const getDjangoApiUrl = () => {
  if (Platform.OS === 'web') {
    return 'http://localhost:8000/api/auth/google/';
  }

  const debuggerHost = Constants.expoConfig?.hostUri || Constants.manifest2?.extra?.expoGo?.debuggerHost;
  const localhostIp = debuggerHost ? debuggerHost.split(':')[0] : null;

  if (localhostIp) {
    return `http://${localhostIp}:8000/api/auth/google/`;
  }

  // Android Studio emulator (AVD)
  return 'http://10.0.2.2:8000/api/auth/google/';
};

const DJANGO_API_URL = getDjangoApiUrl();

export default function LoginScreen() {
  const { setToken } = useAuth();

  // Configure GoogleSignin only when the component actually mounts on the device.
  // Do NOT configure it at the module level because Expo Router (typedRoutes)
  // may statically import/evaluate this file in an environment where the native
  // module is unavailable. This could cause GoogleSignin to be undefined and
  // crash when the router loads the route tree.
  useEffect(() => {
    if (Platform.OS !== 'web' && GoogleSignin) {
      GoogleSignin.configure({
        webClientId: WEB_CLIENT_ID,
      });
    }
  }, []);

  // ==========================================
  // WEB FLOW: keep using expo-auth-session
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
    if (Platform.OS !== 'web') return;

    if (window.location.hash) {
      const params = new URLSearchParams(window.location.hash.replace('#', '?'));
      const accessToken = params.get('access_token');
      const idToken = params.get('id_token');
      const googleToken = accessToken || idToken;
      if (googleToken) {
        window.history.replaceState({}, document.title, window.location.pathname);
        sendTokenToDjango(googleToken);
        return;
      }
    }

    if (webResponse?.type === 'success') {
      const { access_token, id_token } = webResponse.authentication || {};
      const googleToken = access_token || id_token;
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
      const apiResponse = await fetch(DJANGO_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ access_token: googleToken }),
      });

      const data = await apiResponse.json();

      if (apiResponse.ok) {
        const sessionToken = data.key || data.access_token;
        setToken(sessionToken);
      } else {
        Alert.alert('Failed', 'Authentication with server failed');
        console.error('Django Error Response:', data);
      }
    } catch (error) {
      Alert.alert('Connection Error', 'Cannot connect to Django server');
      console.error('Connection Error:', error);
    }
  };

  // ==========================================
  // NATIVE FLOW (Android/iOS): use the native Google Sign-In SDK
  // No browser flow -> no custom scheme, no redirect URI, and no PKCE.
  // Only the package name + SHA-1 need to be correctly configured
  // in the Android Client on Google Cloud Console.
  // ==========================================
  const handleNativeLogin = async () => {
    if (!GoogleSignin) {
      console.error(
        'GoogleSignin module is unavailable - native module is not linked correctly. Rebuild the app.'
      );
      Alert.alert(
        'Configuration Error',
        'App is not built correctly with Google Sign-In. Please rebuild (npx expo run:android).'
      );
      return;
    }

    try {
      await GoogleSignin.hasPlayServices();

      await GoogleSignin.signIn();

      // The Django backend (_fetch_user_info) calls Google's REST userinfo
      // endpoint, which requires a real OAuth access_token - it cannot accept
      // an idToken (JWT). Fetch the access_token via getTokens() so it matches
      // what the (working) web flow already sends.
      const tokens = await GoogleSignin.getTokens();
      const accessToken = tokens?.accessToken;

      if (!accessToken) {
        console.error('Access token not found in response:', tokens);
        Alert.alert('Login Error', 'Cannot retrieve token from Google');
        return;
      }

      await sendTokenToDjango(accessToken);
    } catch (error: any) {
      if (error?.code === statusCodes.SIGN_IN_CANCELLED) {
        return;
      }

      if (error?.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        Alert.alert('Login Error', 'Device/emulator is missing Google Play Services');
        return;
      }

      console.error('Google Sign-In error:', error);
      Alert.alert('Login Error', 'Cannot authenticate with Google');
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
    <View style={styles.container}>
      <Text style={styles.title}>Welcome back</Text>
      <TouchableOpacity
        disabled={!isRequestReady}
        style={[styles.googleButton, !isRequestReady && styles.disabledButton]}
        onPress={handleLogin}
      >
        <Text style={styles.buttonText}>Login with Google</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 20,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 30,
  },
  googleButton: {
    backgroundColor: '#4285F4',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  disabledButton: {
    backgroundColor: '#A4C2F4',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});