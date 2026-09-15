import { useEffect, useState } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useLocalSearchParams, router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { getProductDetail } from '@/services/bookingApi';
import type { ProductDetail } from '@/services/bookingApi';
import { useAuth } from '@/context/AuthContext';

export default function Booking() {
  const { productCode, tripName, points, stageId, label } = useLocalSearchParams<{
    productCode: string;
    tripName?: string;
    points?: string;
    stageId?: string;
    label?: string;
  }>();
  const { requireAuth } = useAuth();

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadProduct();
  }, [productCode]);

  async function loadProduct() {
    try {
      setLoading(true);
      setError(null);
      const data = await getProductDetail(productCode);
      setProduct(data);
    } catch (err) {
      console.error('Product detail load error:', err);
      setError('Could not load product details. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function goToEngine() {
    if (!product) return;
    router.push({
      pathname: '/engine',
      params: {
        productCode: product.productCode,
        name: product.name,
      },
    });
  }

  function handleBook() {
    if (!product) return;

    requireAuth(
      () => goToEngine(),
      () =>
        Alert.alert(
          'Please sign in',
          'You need to sign in before you can book this experience.',
          [
            {
              text: 'OK',
              onPress: () =>
                router.push({
                  pathname: '/login',
                  params: {
                    redirect: `/booking?productCode=${product.productCode}`,
                  },
                }),
            },
          ]
        )
    );
  }

  // Back to map
  function handleBackToMap() {
    router.navigate({
      pathname: '/(tabs)/map',
      params: { tripName, points, stageId, label },
    });
  }

  const screenHeaderOptions = {
    headerShown: true,
    headerTitle: 'Booking',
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
        onPress={handleBackToMap}
        style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}
      >
        <Ionicons name="arrow-back" size={20} color="#fff" />
        <Text className="font-gothic-bold text-white text-base ml-1">Back</Text>
      </TouchableOpacity>
    ),
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <Stack.Screen options={screenHeaderOptions} />
        <ActivityIndicator size="large" color="#0B2E5C" />
      </View>
    );
  }

  if (error || !product) {
    return (
      <View className="flex-1 items-center justify-center bg-white px-6">
        <Stack.Screen options={screenHeaderOptions} />
        <Text className="font-gothic text-gray-500 text-center mb-4">
          {error ?? 'Product not found.'}
        </Text>
        <TouchableOpacity
          onPress={loadProduct}
          className="bg-[#0B2E5C] rounded-xl px-6 py-3"
        >
          <Text className="text-white font-gothic-bold">Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const lowestPrice = product.priceOptions.length
    ? Math.min(...product.priceOptions.map((p) => Number(p.price)))
    : null;

  return (
    <View className="flex-1 bg-white">
      <Stack.Screen options={screenHeaderOptions} />

      <ScrollView className="flex-1 bg-white">
        {product.itemUrl ? (
          <Image
            source={{ uri: product.itemUrl }}
            className="w-full h-56"
            resizeMode="cover"
          />
        ) : (
          <View className="w-full h-56 bg-gray-100 items-center justify-center">
            <Text className="font-gothic text-gray-400">No image</Text>
          </View>
        )}

        <View className="px-5 pt-5">
          <Text className="font-gothic-bold text-2xl text-[#0B2E5C] mb-1">
            {product.name}
          </Text>

          {product.address ? (
            <Text className="font-gothic text-sm text-gray-500 mb-3">
              {product.address}
            </Text>
          ) : null}

          <View className="flex-row items-center mb-4">
            {product.durationMinutes ? (
              <View className="bg-[#00A7B8]/10 rounded-full px-3 py-1 mr-2">
                <Text className="font-gothic text-xs text-[#00A7B8]">
                  {Math.round(product.durationMinutes / 60)}h
                </Text>
              </View>
            ) : null}

            {lowestPrice !== null && (
              <View className="bg-[#FFBD00]/20 rounded-full px-3 py-1">
                <Text className="font-gothic text-xs text-[#0B2E5C]">
                  From ${lowestPrice.toFixed(0)}
                </Text>
              </View>
            )}
          </View>

          <Text className="font-gothic text-base text-gray-700 leading-6 mb-6">
            {product.shortDescription}
          </Text>

          {product.description ? (
            <Text className="font-gothic text-sm text-gray-500 leading-6 mb-6">
              {product.description.replace(/&nbsp;/g, ' ')}
            </Text>
          ) : null}

          <Text className="font-gothic-bold text-base text-[#0B2E5C] mb-3">
            Pricing
          </Text>

          {product.priceOptions.map((option) => (
            <View
              key={option.id}
              className="flex-row justify-between items-center py-3 border-b border-gray-100"
            >
              <Text className="font-gothic text-gray-700">{option.label}</Text>
              <Text className="font-gothic-bold text-[#0B2E5C]">
                ${Number(option.price).toFixed(2)}
              </Text>
            </View>
          ))}
        </View>

        <View className="px-5 py-6">
          <TouchableOpacity
            onPress={handleBook}
            className="bg-[#0B2E5C] rounded-xl py-4 items-center"
          >
            <Text className="text-white font-gothic-bold text-base">
              Book now
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}