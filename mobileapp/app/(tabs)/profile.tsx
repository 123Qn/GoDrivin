import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Alert, Platform, Image } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { GoogleSignin } from '@react-native-google-signin/google-signin';

const getLogoutApiUrl = () => {
  if (Platform.OS === 'web') {
    return 'http://localhost:8000/auth/logout/';
  }

  const apiBase = process.env.EXPO_PUBLIC_API_URL;
  if (apiBase) {
    return `${apiBase}/auth/logout/`;
  }

  if (Platform.OS === 'ios') {
    return 'http://localhost:8000/auth/logout/';
  }
  return 'http://10.0.2.2:8000/auth/logout/';
};

const LOGOUT_API_URL = getLogoutApiUrl();

export default function ProfileScreen() {
  const { setToken, isGuest, userToken, userInfo } = useAuth();
  const router = useRouter();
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

  // UI-only 
  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'This cannot be reversed. This account will terminate after you click the button.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            // TODO: hook up real account deletion endpoint later
            console.log('Delete account requested (UI only, not implemented yet)');
          },
        },
      ]
    );
  };

  const handleGoToLogin = () => {
    router.push('/login');
  };

  const displayName = userInfo?.name || (isGuest ? 'Guest' : 'User');
  const displayEmail = userInfo?.email || (isGuest ? 'Browsing as guest' : '');

  return (
    <View className="flex-1 px-4 pt-6">
      {isLoggingOut && (
        <View className="absolute inset-0 bg-white/90 z-10" pointerEvents="none" />
      )}

      {/* Profile card */}
      <View className="bg-white rounded-2xl items-center py-6 px-4 shadow-sm">
        {userInfo?.photo ? (
          <Image
            source={{ uri: userInfo.photo }}
            className="w-20 h-20 rounded-full mb-3"
          />
        ) : (
          <View className="w-20 h-20 rounded-full bg-gray-300 mb-3 items-center justify-center">
            <Text className="font-gothic-bold text-2xl text-white">
              {displayName.charAt(0).toUpperCase()}
            </Text>
          </View>
        )}

        <Text className="font-gothic-bold text-base text-gray-900 mb-1">
          {displayName}
        </Text>
        {!!displayEmail && (
          <Text className="font-gothic text-sm text-gray-500 mb-5">
            {displayEmail}
          </Text>
        )}

        {userToken && !isGuest && (
          <TouchableOpacity
            className="bg-[#F4B400] py-3 px-10 rounded-3xl w-full items-center"
            onPress={handleLogout}
          >
            <Text
              className="font-gothic-bold text-gray-900 text-base"
              style={{ lineHeight: 22 }}
            >
              Log Out
            </Text>
          </TouchableOpacity>
        )}

        {isGuest && (
          <TouchableOpacity
            className="bg-[#F4B400] py-3 px-10 rounded-3xl w-full items-center"
            onPress={handleGoToLogin}
          >
            <Text
              className="font-gothic-bold text-gray-900 text-base"
              style={{ lineHeight: 22 }}
            >
              Log In
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Delete account card */}
      {userToken && !isGuest && (
        <View className="bg-white rounded-2xl mt-4 p-4 flex-row items-center justify-between shadow-sm">
          <View className="flex-1 pr-3">
            <Text className="font-gothic-bold text-sm text-gray-900 mb-1">
              Unconnect with GoDrivin
            </Text>
            <Text className="font-gothic text-xs text-gray-500" style={{ lineHeight: 16 }}>
              This can not be reverse this account will terminate after click button
            </Text>
          </View>

          <TouchableOpacity
            className="bg-[#F4B400] py-2.5 px-6 rounded-3xl"
            onPress={handleDeleteAccount}
          >
            <Text className="font-gothic-bold text-gray-900 text-sm">Delete</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}