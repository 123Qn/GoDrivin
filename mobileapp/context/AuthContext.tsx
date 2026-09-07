import React, { createContext, useContext, useState, useEffect } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';

const TOKEN_KEY = 'userToken';

const getVerifyApiUrl = () => {
  if (Platform.OS === 'web') {
    return 'http://localhost:8000/auth/verify/';
  }

  const debuggerHost = Constants.expoConfig?.hostUri || Constants.manifest2?.extra?.expoGo?.debuggerHost;
  const localhostIp = debuggerHost ? debuggerHost.split(':')[0] : null;

  if (localhostIp) {
    return `http://${localhostIp}:8000/auth/verify/`;
  }

  return 'http://192.168.0.254:8000/auth/verify/';// this is my local phone change to your local ip  or http://
};

const VERIFY_API_URL = getVerifyApiUrl();

type AuthContextType = {
  userToken: string | null;
  setToken: (token: string | null) => void;
  isLoading: boolean;
  isGuest: boolean;
  continueAsGuest: () => void;
  requireAuth: (onAuthenticated: () => void, onNeedsLogin?: () => void) => void;
};

const AuthContext = createContext<AuthContextType>({
  userToken: null,
  setToken: () => {},
  isLoading: true,
  isGuest: false,
  continueAsGuest: () => {},
  requireAuth: () => {},
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [userToken, setUserToken] = useState<string | null>(null);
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

        // check token validity with the server
        try {
          const response = await fetch(VERIFY_API_URL, {
            method: 'GET',
            headers: { Authorization: `Token ${token}` },
          });

          if (response.ok) {
            setUserToken(token);
          } else {
            // expired or invalid token, clear it
            await clearStoredToken();
            setUserToken(null);
          }
        } catch (networkError) {
          // could not reach server, keep the token for offline use
          // temporarily set the token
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
    } else {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
    }
  };

  const setToken = (token: string | null) => {
    setUserToken(token);

    if (token) {
      setIsGuest(false);
    }

    if (Platform.OS === 'web') {
      if (token) {
        localStorage.setItem(TOKEN_KEY, token);
      } else {
        localStorage.removeItem(TOKEN_KEY);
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
      value={{ userToken, setToken, isLoading, isGuest, continueAsGuest, requireAuth }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);