import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Alert, Platform } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { GoogleSignin } from '@react-native-google-signin/google-signin';

const getLogoutApiUrl = () => {
  if (Platform.OS === 'web') {
    return 'http://localhost:8000/auth/logout/';
  }

  // take from .env — automatically set to the current machine's IP by the script scripts/detect-ip.js each time you run npm run android/ios/start.
  // from scripts/detect-ip.js, it will set the environment variable EXPO_PUBLIC_API_URL to the correct IP address of your machine.
  const apiBase = process.env.EXPO_PUBLIC_API_URL;
  if (apiBase) {
    return `${apiBase}/auth/logout/`;
  }

  // Fallback when detect-ip.js hasn't run or .env is missing
  if (Platform.OS === 'ios') {
    return 'http://localhost:8000/auth/logout/';
  }
  return 'http://10.0.2.2:8000/auth/logout/';
};

const LOGOUT_API_URL = getLogoutApiUrl();

export default function ProfileScreen() {
  const { setToken, isGuest, userToken } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = () => {
    setIsLoggingOut(true);

    Alert.alert('Log Out', 'Are you sure you want to log out?', [
      {
        text: 'Cancel',
        style: 'cancel',
        onPress: () => setIsLoggingOut(false),
      },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: async () => {
          if (userToken) {
            try {
              await fetch(LOGOUT_API_URL, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Token ${userToken}`,
                },
              });
            } catch (error) {
              console.error('Server logout error:', error);
            }
          }

          if (Platform.OS !== 'web') {
            try {
              await GoogleSignin.signOut();
            } catch (error) {
              console.error('Google sign-out error:', error);
            }
          }

          setToken(null);
          setIsLoggingOut(false);
        },
      },
    ]);
  };

  return (
    <View className="flex-1 justify-center items-center bg-[#e8f4f8]">
      {isLoggingOut && (
        <View className="absolute inset-0 bg-white/90 z-10" pointerEvents="none" />
      )}

      <Text className="font-gothic text-lg mb-6" style={{ lineHeight: 24 }}>
        This is the MAIN content of the Profile Screen
      </Text>

      {userToken && !isGuest && (
        <TouchableOpacity
          className="bg-[#EA4335] py-3.5 px-10 rounded-3xl"
          onPress={handleLogout}
        >
          <Text className="font-gothic-bold text-white text-base" style={{ lineHeight: 22 }}>
            Log Out
          </Text>
        </TouchableOpacity>
      )}

      {isGuest && (
        <Text className="font-gothic text-sm text-gray-500" style={{ lineHeight: 20 }}>
          You're browsing as a guest.
        </Text>
      )}
    </View>
  );
}