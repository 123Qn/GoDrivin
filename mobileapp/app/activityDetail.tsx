import { View, ScrollView, Text, TouchableOpacity } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

/** Read-only activity detail for the database-backed proof of concept. */
export default function ActivityDetail() {
  const router = useRouter();
  const { name, description, price, currency, address } = useLocalSearchParams<{
    name?: string; description?: string; price?: string; currency?: string; address?: string;
  }>();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#ffffff' }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          padding: 22,
          paddingBottom: 40,
        }}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          accessibilityRole="button"
        >
          <Text style={{ color: '#12365D', fontSize: 16 }}>
            ‹ Back to map
          </Text>
        </TouchableOpacity>
        <Text style={{ color: '#12365D', fontSize: 26, fontWeight: '700', marginTop: 26 }}>{name || 'Activity'}</Text>
        <Text style={{ color: '#12365D', fontSize: 19, marginTop: 14, fontWeight: '600' }}>
          {price ? `${currency || 'AUD'} ${Number(price).toFixed(0)}` : 'Price not available'}
        </Text>
        {!!address && <Text style={{ color: '#45556c', marginTop: 14 }}>{address}</Text>}
        <Text style={{ color: '#45556c', fontSize: 15, lineHeight: 22, marginTop: 20 }}>
          {description || 'Additional activity information is not available yet.'}
        </Text>
        <View style={{ backgroundColor: '#fff4ce', padding: 14, borderRadius: 12, marginTop: 28 }}>
          <Text style={{ color: '#12365D' }}>This activity is a GoDrivin database demonstration. Booking and payment are not available yet.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
