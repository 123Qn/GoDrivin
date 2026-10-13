import { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Alert, Platform, ImageBackground, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { useAuth, type UserInfo } from '../context/AuthContext';
import { AUTH_GOOGLE_IDTOKEN_URL } from '@/lib/apiconfig';
import { GOOGLE_WEB_CLIENT_ID } from '@/lib/googleAuthConfig';

WebBrowser.maybeCompleteAuthSession();

const isWeb = Platform.OS === 'web';
const isIOS = Platform.OS === 'ios';

/** SECURITY: only allow internal app paths like "/map". Blocks "https://..." and "//evil.com". */
function isSafeRedirect(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//');
}

/** Exchange a Google ID token for our Django session token. Returns null on failure. */
async function exchangeGoogleToken(idToken: string): Promise<string | null> {
  try {
    const res = await fetch(AUTH_GOOGLE_IDTOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id_token: idToken }),
    });
    const data = await res.json();
    return res.ok ? data.key ?? data.access_token ?? null : null;
  } catch {
    return null;
  }
}

export default function LoginScreen() {
  const { userToken, setToken, setUserInfo, continueAsGuest } = useAuth();
  const router = useRouter();
  const { redirect } = useLocalSearchParams<{ redirect?: string }>();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);

  // `redirect` comes from the URL (anyone can open godrivin://login?redirect=...),
  // so only internal paths are allowed.
const leaveLogin = useCallback(() => {
  // Clear every screen left over from before login (guest or previous account)
  if (router.canDismiss()) router.dismissAll();

  if (isSafeRedirect(redirect)) router.replace(redirect as any);
  else router.replace('/(tabs)');
}, [redirect, router]);

  // Leave once a token exists. Also covers opening /login while already signed in.
  useEffect(() => {
    if (userToken) leaveLogin();
  }, [userToken]);

  const fail = (title: string, message: string) => {
    setBusy(false);
    Alert.alert(title, message);
  };

  /** Shared by web + native: verify with our backend, then save user + token. */
  const completeLogin = async (idToken: string, user?: UserInfo) => {
    const token = await exchangeGoogleToken(idToken);
    if (!token) {
      // Backend rejected it: sign out of Google so the user can pick an account again.
      if (!isWeb) await GoogleSignin.signOut().catch(() => { });
      return fail('Login failed', 'Could not sign in with the server. Please try again.');
    }
    if (user) setUserInfo(user); // save profile BEFORE the token so the next screen has it
    setToken(token);             // triggers leaveLogin() via the effect above
    setBusy(false);
  };

  // ---------- Web (expo-auth-session checks the OAuth `state`, so unrequested tokens are rejected)
  const [webRequest, webResponse, webPromptAsync] = Google.useAuthRequest({
    clientId: GOOGLE_WEB_CLIENT_ID,
    webClientId: GOOGLE_WEB_CLIENT_ID,
    redirectUri: isWeb ? window.location.origin : undefined,
    scopes: ['profile', 'email'],
    extraParams: { prompt: 'select_account' },
  });

  useEffect(() => {
    if (webResponse?.type !== 'success') return;
    // Only accept an ID token (it has an "aud" claim the backend can verify)
    const idToken = webResponse.params?.id_token ?? webResponse.authentication?.idToken;
    if (idToken) completeLogin(idToken);
    else fail('Login failed', 'Google did not return an ID token.');
  }, [webResponse]);

  // ---------- Android / iOS
  const nativeLogin = async () => {
    if (!GoogleSignin) return fail('Configuration error', 'Rebuild the app (npx expo run:android).');
    setBusy(true);
    try {
      await GoogleSignin.hasPlayServices();
      const result: any = await GoogleSignin.signIn();
      if (result?.type === 'cancelled') return setBusy(false);

      const u = result?.data?.user ?? result?.user;
      const { idToken } = await GoogleSignin.getTokens();
      if (!idToken) return fail('Login error', 'Could not get a token from Google.');

      await completeLogin(
        idToken,
        u ? { name: u.name ?? null, email: u.email ?? null, photo: u.photo ?? null } : undefined,
      );
    } catch (e: any) {
      if (e?.code === statusCodes.SIGN_IN_CANCELLED) return setBusy(false);
      if (e?.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        return fail('Login error', 'Google Play Services is not available on this device.');
      }
      fail('Login error', 'Something went wrong. Please try again.');
    }
  };

  const handleLogin = () => (isWeb ? webPromptAsync() : nativeLogin());

  // Guests have no token, so the effect won't fire: navigate here instead.
  const handleGuest = () => {
    continueAsGuest();
    leaveLogin();
  };

  const loginDisabled = busy || (isWeb && !webRequest);

  return (
    <ImageBackground className="flex-1" source={require('../assets/images/godrivinLogin.jpg')} resizeMode="cover">
      <View className="absolute inset-0 bg-black/15" />
      {isIOS && busy && <View className="absolute inset-0 bg-white/90 z-10" pointerEvents="none" />}

      <View className="items-center" style={{ paddingTop: insets.top + 100 }}>
        <Image source={require('../assets/images/godrivinLogo.jpg')} className="w-[130px] h-[130px]" resizeMode="contain" />
      </View>

      <View className="items-center px-6" style={{ marginTop: 20 }}>
        <Text className="font-gothic-bold text-white text-2xl text-center" style={{ lineHeight: 40 }}>
          Inspirational Self-Drive Journeys
        </Text>
      </View>

      <View className="flex-1" />

      <View className="bg-white/90 rounded-t-[28px] pt-6 px-6 items-center" style={{ paddingBottom: insets.bottom + 24 }}>
        <Text className="font-gothic text-[15px] font-semibold text-gray-800 mb-4" style={{ lineHeight: 22 }}>
          Welcome Back!
        </Text>

        <TouchableOpacity
          disabled={loginDisabled}
          onPress={handleLogin}
          className={`bg-[#F4B400] py-3.5 px-10 rounded-3xl w-full flex-row justify-center items-center mb-4 ${loginDisabled ? 'opacity-50' : ''}`}
        >
          <MaterialCommunityIcons name="google" size={20} color="#333" style={{ marginRight: 8 }} />
          <Text className="font-gothic-bold text-gray-800 text-base" style={{ lineHeight: 22 }}>
            Sign in with Google
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleGuest}
          className="bg-[#F4B400] py-3.5 px-10 rounded-3xl w-full items-center"
        >
          <Text className="font-gothic-bold text-gray-800 text-base" style={{ lineHeight: 22 }}>
            Continue As Guest
          </Text>
        </TouchableOpacity>
      </View>
    </ImageBackground>
  );
}

