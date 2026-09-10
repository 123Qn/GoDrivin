import React, { createContext, useContext, useState, useEffect } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'userToken';
const USER_INFO_KEY = 'userInfo';

const getApiBase = () => {
  if (Platform.OS === 'web') {
    return 'http://localhost:8000';
  }
  const apiBase = process.env.EXPO_PUBLIC_API_URL;
  if (apiBase) return apiBase;

  if (Platform.OS === 'ios') {
    return 'http://localhost:8000';
  }
  return 'http://10.0.2.2:8000';
};

const VERIFY_API_URL = `${getApiBase()}/auth/verify/`;

export type UserInfo = {
  name: string | null;
  email: string | null;
  photo: string | null;
};

type AuthContextType = {
  userToken: string | null;
  userInfo: UserInfo | null;
  setToken: (token: string | null) => void;
  setUserInfo: (info: UserInfo | null) => void;
  isLoading: boolean;
  isGuest: boolean;
  continueAsGuest: () => void;
  requireAuth: (onAuthenticated: () => void, onNeedsLogin?: () => void) => void;
};

const AuthContext = createContext<AuthContextType>({
  userToken: null,
  userInfo: null,
  setToken: () => {},
  setUserInfo: () => {},
  isLoading: true,
  isGuest: false,
  continueAsGuest: () => {},
  requireAuth: () => {},
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [userToken, setUserToken] = useState<string | null>(null);
  const [userInfo, setUserInfoState] = useState<UserInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGuest, setIsGuest] = useState(false);

  useEffect(() => {
    const loadToken = async () => {
      try {
        const token =
          Platform.OS === 'web'
            ? localStorage.getItem(TOKEN_KEY)
            : await SecureStore.getItemAsync(TOKEN_KEY);

        if (!token) {
          setUserToken(null);
          setIsLoading(false);
          return;
        }

        // load cached user info from storage first, so UI has something
        // to show immediately while we verify the token with the server
        const storedInfo =
          Platform.OS === 'web'
            ? localStorage.getItem(USER_INFO_KEY)
            : await SecureStore.getItemAsync(USER_INFO_KEY);

        if (storedInfo) {
          try {
            setUserInfoState(JSON.parse(storedInfo));
          } catch {
            // will just show empty profile
          }
        }

        try {
          const response = await fetch(VERIFY_API_URL, {
            method: 'GET',
            headers: { Authorization: `Token ${token}` },
          });

          if (response.ok) {
            setUserToken(token);
          } else {
            await clearStoredToken();
            setUserToken(null);
            setUserInfoState(null);
          }
        } catch (networkError) {
          console.error('Verify session network error:', networkError);
          setUserToken(token);
        }
      } catch (error) {
        console.error('Failed to load saved token:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadToken();
  }, []);

  const clearStoredToken = async () => {
    if (Platform.OS === 'web') {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_INFO_KEY);
    } else {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      await SecureStore.deleteItemAsync(USER_INFO_KEY);
    }
  };

  const setToken = (token: string | null) => {
    setUserToken(token);

    if (token) {
      setIsGuest(false);
    } else {
      // clear cached profile info on logout
      setUserInfoState(null);
    }

    if (Platform.OS === 'web') {
      if (token) {
        localStorage.setItem(TOKEN_KEY, token);
      } else {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_INFO_KEY);
      }
      return;
    }

    if (token) {
      SecureStore.setItemAsync(TOKEN_KEY, token).catch((error) =>
        console.error('Failed to save token:', error)
      );
    } else {
      SecureStore.deleteItemAsync(TOKEN_KEY).catch((error) =>
        console.error('Failed to remove token:', error)
      );
      SecureStore.deleteItemAsync(USER_INFO_KEY).catch(() => {});
    }
  };

  const setUserInfo = (info: UserInfo | null) => {
    setUserInfoState(info);

    if (Platform.OS === 'web') {
      if (info) {
        localStorage.setItem(USER_INFO_KEY, JSON.stringify(info));
      } else {
        localStorage.removeItem(USER_INFO_KEY);
      }
      return;
    }

    if (info) {
      SecureStore.setItemAsync(USER_INFO_KEY, JSON.stringify(info)).catch((error) =>
        console.error('Failed to save user info:', error)
      );
    } else {
      SecureStore.deleteItemAsync(USER_INFO_KEY).catch(() => {});
    }
  };

  const continueAsGuest = () => {
    setUserToken(null);
    setIsGuest(true);
  };

  const requireAuth = (onAuthenticated: () => void, onNeedsLogin?: () => void) => {
    if (userToken) {
      onAuthenticated();
      return;
    }
    if (onNeedsLogin) {
      onNeedsLogin();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        userToken,
        userInfo,
        setToken,
        setUserInfo,
        isLoading,
        isGuest,
        continueAsGuest,
        requireAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);