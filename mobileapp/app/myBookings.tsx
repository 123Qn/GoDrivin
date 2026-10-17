import { ScrollView } from 'react-native';
import { Stack } from 'expo-router';
import BookingReceived from '@/components/BookingReceived';

// Page that shows the user's booking receipts (opened from Profile > My bookings)
export default function MyBookingsScreen() {
  return (
    <ScrollView className="flex-1 bg-gray-100" contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: 'My bookings',
          headerStyle: { backgroundColor: '#0B2E5C' },
          headerTintColor: '#fff',
        }}
      />
      {/* Same receipt list that used to sit inside the Profile page */}
      <BookingReceived />
    </ScrollView>
  );
}