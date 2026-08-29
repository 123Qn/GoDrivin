import React, { createContext, useContext, useState, useEffect } from 'react';
import { Platform } from 'react-native';

type AuthContextType = {
  userToken: string | null;
  setToken: (token: string | null) => void;
  isLoading: boolean;
};

const AuthContext = createContext<AuthContextType>({
  userToken: null,
  setToken: () => {},
  isLoading: true,
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [userToken, setUserToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // retrieve the token from localStorage on web or AsyncStorage on mobile when the app starts
    if (Platform.OS === 'web') {
      const token = localStorage.getItem('userToken');
      setUserToken(token);
    }
    setIsLoading(false);
  }, []);

  const setToken = (token: string | null) => {
    setUserToken(token);
    if (Platform.OS === 'web') {
      if (token) {
        localStorage.setItem('userToken', token);
      } else {
        localStorage.removeItem('userToken');
      }
    }
  };

  return (
    <AuthContext.Provider value={{ userToken, setToken, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);