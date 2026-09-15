import { useState, useRef } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { WebView, WebViewNavigation } from 'react-native-webview';
import { useLocalSearchParams, Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/context/AuthContext';
import { API_BASE_URL } from '@/lib/apiconfig';

type CheckoutSessionResponse = {
  orderNumber: string;
  bookingId: number;
  checkoutUrl: string;
};

const CONFIRMATION_URL_HINTS = ['confirm', 'receipt', 'thank', 'success'];

export default function Engine() {
  const { productCode, name } = useLocalSearchParams<{
    productCode: string;
    name: string;
  }>();
  const { userToken } = useAuth();

  const [loading, setLoading] = useState(false);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [orderNumber, setOrderNumber] = useState<string | null>(null);

  const hasMarkedConfirmed = useRef(false);

  async function handleStartCheckout() {
    if (!productCode) {
      Alert.alert('Error', 'Could not determine which product to book.');
      return;
    }

    if (!userToken) {
      Alert.alert('Sign in required', 'Please go back and sign in first.');
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(
        `${API_BASE_URL}/rezdy-Booking/checkout-session/`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Token ${userToken}`,
          },
          body: JSON.stringify({ productCode }),
        }
      );

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error ?? `Request failed (${response.status})`);
      }

      const data: CheckoutSessionResponse = await response.json();
      setCheckoutUrl(data.checkoutUrl);
      setOrderNumber(data.orderNumber);
    } catch (error) {
      console.error('Checkout session error:', error);
      Alert.alert('Error', 'Could not start checkout. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function markBookingConfirmed() {
    if (!orderNumber || hasMarkedConfirmed.current) return;
    hasMarkedConfirmed.current = true;

    try {
      await fetch(`${API_BASE_URL}/rezdy-Booking/mark-confirmed/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Token ${userToken}`,
        },
        body: JSON.stringify({ orderNumber }),
      });
    } catch (error) {
      console.error('mark-confirmed error:', error);
    } finally {
      {/*Navigate back to map*/ }

      Alert.alert(
        'Booking confirmed!',
        'Your booking was successful. Taking you back to the map.',
        [
          {
            text: 'OK',
            onPress: () => router.replace('/(tabs)/map'),
          },
        ]
      );
    }
  }

  function handleNavigationStateChange(navState: WebViewNavigation) {
    console.log('WebView navigated to:', navState.url);

    const urlLower = navState.url.toLowerCase();
    const looksLikeConfirmation = CONFIRMATION_URL_HINTS.some((hint) =>
      urlLower.includes(hint)
    );

    if (looksLikeConfirmation) {
      markBookingConfirmed();
    }
  }

  const screenTitle = checkoutUrl ? 'Booking via Rezdy' : name ?? 'Booking';

  const screenHeaderOptions = {
    headerShown: true,
    headerTitle: screenTitle,
    headerStyle: { backgroundColor: '#0B2E5C' },
    headerTintColor: '#fff',
    headerTitleAlign: 'center' as const,
    headerTitleStyle: {
      fontFamily: 'CenturyGothic-Bold',
      fontSize: 18,
    },
    headerShadowVisible: false,
    headerLeft: () => (
      <TouchableOpacity
        onPress={() => router.back()}
        style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}
      >
        <Ionicons name="arrow-back" size={20} color="#fff" />
        <Text className="font-gothic-bold text-white text-base ml-1">Back</Text>
      </TouchableOpacity>
    ),
  };

  if (checkoutUrl) {
    return (
      <View className="flex-1">
        <Stack.Screen options={screenHeaderOptions} />
        <WebView
          source={{ uri: checkoutUrl }}
          startInLoadingState
          onNavigationStateChange={handleNavigationStateChange}
          renderLoading={() => (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="large" color="#0B2E5C" />
            </View>
          )}
        />
      </View>
    );
  }

  return (
    <View className="flex-1 items-center justify-center bg-white px-6">
      <Stack.Screen options={screenHeaderOptions} />

      <Text className="font-gothic-bold text-xl text-[#0B2E5C] mb-2 text-center">
        {name ?? 'Ready to book'}
      </Text>
      <Text className="font-gothic text-sm text-gray-500 mb-8 text-center">
        You'll be taken to Rezdy's secure booking and payment page. Choose
        your date, guest count, and enter your details directly there.
      </Text>

      <TouchableOpacity
        onPress={handleStartCheckout}
        disabled={loading}
        className="bg-[#0B2E5C] rounded-xl py-4 px-8 items-center"
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text className="text-white font-gothic-bold">
            Continue to booking
          </Text>
        )}
      </TouchableOpacity>
    </View>
  );
}