import { Platform } from 'react-native';

export function getApiBase(): string {
  if (Platform.OS === 'web') {
    return 'http://localhost:8000';
  }

  const apiBase = process.env.EXPO_PUBLIC_API_URL;
  if (apiBase) return apiBase;

  if (Platform.OS === 'ios') {
    return 'http://localhost:8000';
  }

  // Android emulator loopback to host machine
  return 'http://10.0.2.2:8000';
}

export const API_BASE_URL = getApiBase();

export const AUTH_VERIFY_URL = `${API_BASE_URL}/auth/verify/`;
export const AUTH_GOOGLE_IDTOKEN_URL = `${API_BASE_URL}/auth/google/idtoken/`;
export const AUTH_LOGOUT_URL = `${API_BASE_URL}/auth/logout/`;