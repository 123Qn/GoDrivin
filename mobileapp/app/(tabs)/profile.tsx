import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Alert,
  Platform,
  Image,
  ScrollView,
  KeyboardAvoidingView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { AUTH_LOGOUT_URL } from '@/lib/apiconfig';
import { Ionicons } from '@expo/vector-icons';
import DetailCard from '@/components/DetailCard';
export default function ProfileScreen() {
  const { logout, isGuest, userToken, userInfo } = useAuth();
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const handleLogout = async () => {
    setIsLoggingOut(true);
    if (userToken) {
      try {
        await fetch(AUTH_LOGOUT_URL, {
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
    logout();
    if (router.canDismiss()) router.dismissAll();
    router.replace('/login');
    setIsLoggingOut(false);
  };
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
            console.log('Delete account requested (UI only, not implemented yet)');
          },
        },
      ]
    );
  };
  const handleGoToLogin = () => {
    router.push({ pathname: '/login', params: { redirect: '/(tabs)/profile' } });
  };
  const displayName = userInfo?.name || (isGuest ? 'Guest' : 'User');
  const displayEmail = userInfo?.email || (isGuest ? 'Browsing as guest' : '');
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* ScrollView so the whole page can scroll once the details card is added */}
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
      >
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
              disabled={isLoggingOut}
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
        {userToken && !isGuest && (
          <>
            {/* Delete account card */}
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
            <TouchableOpacity
              className="bg-white rounded-2xl mt-4 p-4 flex-row items-center shadow-sm"
              onPress={() => router.push('/myBookings')}
            >
              <Ionicons name="receipt-outline" size={22} color="#0B2E5C" />
              <Text className="flex-1 ml-3 font-gothic-bold text-sm text-gray-900">My bookings</Text>
              <Ionicons name="chevron-forward" size={20} color="#9ca3af" />
            </TouchableOpacity>
            {/* First name / Last name / Email / Phone / Address + Save */}
            <DetailCard />
            {/* Opens the booking receipts page */}
            
          </>
        )}
      </ScrollView>
      {/* Logging-out overlay: outside the ScrollView so it covers the whole screen */}
      {isLoggingOut && (
        <View className="absolute inset-0 bg-white/90 z-10" pointerEvents="none" />
      )}
    </KeyboardAvoidingView>
  );
}