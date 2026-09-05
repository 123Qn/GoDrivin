import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Platform } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import Constants from 'expo-constants';

// get the logout API URL based on the platform and environment
const getLogoutApiUrl = () => {
  if (Platform.OS === 'web') {
    return 'http://localhost:8000/auth/logout/';
  }

  const debuggerHost =
    Constants.expoConfig?.hostUri ||
    Constants.expoGoConfig?.debuggerHost ||
    Constants.manifest2?.extra?.expoGo?.debuggerHost;
  const localhostIp = debuggerHost ? debuggerHost.split(':')[0] : null;

  if (localhostIp) {
    return `http://${localhostIp}:8000/auth/logout/`;
  }

  if (Platform.OS === 'ios') {
    return 'http://localhost:8000/auth/logout/';
  }

  return 'http://10.0.2.2:8000/auth/logout/';
};

const LOGOUT_API_URL = getLogoutApiUrl();

export default function ProfileScreen() {
  const { setToken, isGuest, userToken } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  //================================
  // Logout Logic
  //================================
  const handleLogout = () => {
    // Show the white overlay right away, before the confirmation alert
    // pops up, so the alert stands out clearly instead of overlapping
    // with the red "Log Out" button underneath it.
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
          // Revoke token server if usertoken exists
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
    <View style={styles.container}>
      {/* White overlay shown from the moment the logout confirmation
          alert opens until the user either cancels or finishes logging out. */}
      {isLoggingOut && <View style={styles.logoutOverlay} pointerEvents="none" />}

      <Text style={styles.text}>This is the MAIN content of the Profile Screen</Text>

      {userToken && !isGuest && (
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Text style={styles.logoutButtonText}>Log Out</Text>
        </TouchableOpacity>
      )}

      {isGuest && <Text style={styles.guestText}>You're browsing as a guest.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#e8f4f8',
  },
  logoutOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.92)',
    zIndex: 10,
  },
  text: {
    fontSize: 18,
    marginBottom: 24,
  },
  logoutButton: {
    backgroundColor: '#EA4335',
    paddingVertical: 14,
    paddingHorizontal: 40,
    borderRadius: 24,
  },
  logoutButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  guestText: {
    fontSize: 14,
    color: '#666',
  },
});