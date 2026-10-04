import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Alert, Platform, ImageBackground, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { useAuth } from '../context/AuthContext';
import { AUTH_GOOGLE_IDTOKEN_URL } from '@/lib/apiconfig';
import { GOOGLE_WEB_CLIENT_ID, GOOGLE_IOS_CLIENT_ID } from '@/lib/googleAuthConfig';

WebBrowser.maybeCompleteAuthSession();

//===============================
// Login Logic
//===============================
export default function LoginScreen() {
  const { setToken, setUserInfo, continueAsGuest } = useAuth();
  const router = useRouter();
  const { redirect } = useLocalSearchParams<{ redirect?: string }>();
  const [isSigningIn, setIsSigningIn] = useState(false);
  const insets = useSafeAreaInsets();

  const stopIosOverlay = () => {
    if (Platform.OS === 'ios') {
      setIsSigningIn(false);
    }
  };

  const returnToPreviousScreen = () => {
    const isSafeRedirect =
      typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//');

    console.log('[login] redirect =', redirect, '| safe =', isSafeRedirect);

    if (isSafeRedirect) {
      router.replace(redirect as any);
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  // ==========================================
  // WEB FLOW: Using expo-auth-session
  // ==========================================
  const webRedirectUri = Platform.OS === 'web' ? window.location.origin : 'http://localhost:8081';

  const [webRequest, webResponse, webPromptAsync] = Google.useAuthRequest({
    clientId: GOOGLE_WEB_CLIENT_ID,
    webClientId: GOOGLE_WEB_CLIENT_ID,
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
      console.log('>>> Sending token to:', AUTH_GOOGLE_IDTOKEN_URL);

      const apiResponse = await fetch(AUTH_GOOGLE_IDTOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id_token: googleToken }),
      });

      const data = await apiResponse.json();

      if (apiResponse.ok) {
        const sessionToken = data.key || data.access_token;
        setToken(sessionToken);
        returnToPreviousScreen();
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

    if (Platform.OS === 'ios') {
      setIsSigningIn(true);
    }

    try {
      await GoogleSignin.hasPlayServices();

      // capture the actual return value from signIn()
      const signInResult = await GoogleSignin.signIn();
      // return user 
      const googleUser =
        (signInResult as any)?.data?.user ?? (signInResult as any)?.user ?? null;

      const tokens = await GoogleSignin.getTokens();
      const idToken = tokens?.idToken;

      if (!idToken) {
        console.error('ID token not found in response:', tokens);
        Alert.alert('Login Error', 'Cannot retrieve token from Google', [
          { text: 'OK', onPress: stopIosOverlay },
        ]);
        return;
      }

      await sendTokenToDjango(idToken);

      if (googleUser) {
        setUserInfo({
          name: googleUser.name ?? null,
          email: googleUser.email ?? null,
          photo: googleUser.photo ?? null,
        });
      }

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

      Alert.alert(
        'Login Error',
        'There was an error during login. Please try again.',
        [{ text: 'OK', onPress: stopIosOverlay }]
      );
    }
  };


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

  const handleContinueAsGuest = () => {
    continueAsGuest();
    returnToPreviousScreen();
  };

  const isRequestReady = Platform.OS === 'web' ? !!webRequest : true;

  return (
    <ImageBackground
      className="flex-1"
      source={require('../assets/images/godrivinLogin.jpg')}
      resizeMode="cover"
    >
      <View className="absolute inset-0 bg-black/15" />

      {Platform.OS === 'ios' && isSigningIn && (
        <View className="absolute inset-0 bg-white/90 z-10" pointerEvents="none" />
      )}

      {/* Logo */}
      <View className="items-center" style={{ paddingTop: insets.top + 100 }}>
        <Image
          source={require('../assets/images/godrivinLogo.jpg')}
          className="w-[130px] h-[130px]"
          resizeMode="contain"
        />
      </View>

      <View className="items-center px-6" style={{ marginTop: 20 }}>
        <Text
          className="font-gothic-bold text-white text-2xl text-center"
          style={{ lineHeight: 40 }}
        >
          Inspirational Self-Drive Journeys
        </Text>
      </View>

      <View className="flex-1" />

      <View
        className="bg-white/90 rounded-t-[28px] pt-6 px-6 items-center"
        style={{ paddingBottom: insets.bottom + 24 }}
      >
        <Text
          className="font-gothic text-[15px] font-semibold text-gray-800 mb-4"
          style={{ lineHeight: 22 }}
        >
          Welcome Back!
        </Text>

        <TouchableOpacity
          disabled={!isRequestReady}
          className={`bg-[#F4B400] py-3.5 px-10 rounded-3xl w-full flex-row justify-center items-center mb-4 ${!isRequestReady ? 'opacity-50' : ''
            }`}
          onPress={handleLogin}
        >
          <MaterialCommunityIcons name="google" size={20} color="#333" style={{ marginRight: 8 }} />
          <Text
            className="font-gothic-bold text-gray-800 text-base"
            style={{ lineHeight: 22 }}
          >
            Sign in with Google
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          className="bg-[#F4B400] py-3.5 px-10 rounded-3xl w-full items-center"
          onPress={handleContinueAsGuest}
        >
          <Text
            className="font-gothic-bold text-gray-800 text-base"
            style={{ lineHeight: 22 }}
          >
            Continue As Guest
          </Text>
        </TouchableOpacity>
      </View>
    </ImageBackground>
  );
}