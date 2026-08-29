import React, { createContext, useContext, useState, useEffect } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'userToken';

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
    // Retrieve the token from localStorage on web or SecureStore on native
    // when the app starts, so a saved session survives closing/reopening the app.
    const loadToken = async () => {
      try {
        if (Platform.OS === 'web') {
          const token = localStorage.getItem(TOKEN_KEY);
          setUserToken(token);
        } else {
          const token = await SecureStore.getItemAsync(TOKEN_KEY);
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

  const setToken = (token: string | null) => {
    setUserToken(token);

    if (token) {
      // A real login always clears guest mode.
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

    // SecureStore is async, but we don't need to block the UI update above on it.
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

  // Skip login entirely and browse the app without a real session.
  const continueAsGuest = () => {
    setUserToken(null);
    setIsGuest(true);
  };

  // Call this right before any action that requires a real logged-in user
  // (e.g. booking, checkout, profile). If the user is a guest (or has no
  // token), it triggers onNeedsLogin (defaults to just leaving isGuest as-is
  // so the UI can redirect to /login) instead of running the protected action.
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