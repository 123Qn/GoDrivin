import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';

export default function ProfileScreen() {
  const { setToken, isGuest, userToken } = useAuth();

  const handleLogout = () => {
    Alert.alert('Log Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: async () => {

          if (Platform.OS !== 'web') {
            try {
              await GoogleSignin.signOut();
            } catch (error) {
              console.error('Google sign-out error:', error);
            }
          }
          setToken(null);
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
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