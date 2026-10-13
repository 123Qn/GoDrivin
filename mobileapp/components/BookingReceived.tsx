import { useCallback, useState } from 'react';
import { View, Text } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { loadReceivedBookings, type ReceivedBooking } from '@/lib/bookingStorage';

// One "Label:  value" line, laid out like the confirmation email
function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row py-0.5">
      <Text className="font-gothic text-sm text-gray-500 w-[110px]">{label}</Text>
      <Text className="font-gothic text-sm text-gray-900 flex-1">{value || '-'}</Text>
    </View>
  );
}

// "Booking received" section: bookings the user has paid for on this device,
// showing the same details as the confirmation email.
export default function BookingReceived() {
  const { userInfo } = useAuth();
  const [bookings, setBookings] = useState<ReceivedBooking[]>([]);

  // Reload every time the Profile tab is opened, so a new booking shows up straight away
  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadReceivedBookings(userInfo?.email).then((list) => active && setBookings(list));
      return () => {
        active = false;
      };
    }, [userInfo?.email]),
  );

  return (
    <View className="bg-white rounded-2xl mt-4 p-4 shadow-sm">
      <Text className="font-gothic-bold text-base text-gray-900 mb-2">Booking received</Text>

      {bookings.length === 0 ? (
        <Text className="font-gothic text-sm text-gray-500">No bookings yet.</Text>
      ) : (
        bookings.map((b, index) => (
          <View
            key={b.orderNumber}
            className={`py-3 ${index < bookings.length - 1 ? 'border-b border-gray-100' : ''}`}
          >
            <Text className="font-gothic-bold text-[15px] text-[#12365D] mb-2">
              {b.hotelName || 'Hotel booking'}
            </Text>

            <Row label="Hotel" value={b.hotelName} />
            <Row label="Address" value={b.address} />
            <Row label="Room" value={b.roomName} />
            <Row label="Check-in" value={b.checkIn} />
            <Row label="Check-out" value={b.checkOut} />
            <Row label="Total paid" value={b.total} />

            <View className="h-2" />
            <Row label="Booking ref" value={b.orderNumber} />
            {!!b.hotelReference && <Row label="Hotel ref" value={b.hotelReference} />}

            <Text className="font-gothic text-xs text-gray-400 mt-2">Please show this at check-in.</Text>
          </View>
        ))
      )}
    </View>
  );
}