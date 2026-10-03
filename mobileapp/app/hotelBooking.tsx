import { useState } from 'react';
import { Alert, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../context/AuthContext';
export default function HotelBookingPlaceholder() {
  const { hotelName, checkIn, checkOut, price, currency } = useLocalSearchParams<{
    hotelCode: string;
    hotelName: string;
    rateKey?: string;
    checkIn?: string;
    checkOut?: string;
    price?: string;
    currency?: string;
  }>();

  const { userInfo } = useAuth();
  const nameParts = userInfo?.name?.trim().split(/\s+/) ?? [];
  
  const [firstName, setFirstName] = useState(nameParts[0] ?? '');
  const [lastName, setLastName] = useState(nameParts.slice(1).join(' '));
  const [email, setEmail] = useState(userInfo?.email ?? '');
  const [phone, setPhone] = useState('');

  function submitPlaceholder() {
    if (!firstName.trim() || !lastName.trim() || !email.trim()) {
      Alert.alert('Missing details', 'Enter first name, last name and email.');
      return;
    }

    Alert.alert(
      'Booking step placeholder',
      'Guest details are captured. The real Hotelbeds CheckRates / Booking call can be connected in the next iteration.',
      [{ text: 'OK' }],
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#fff' }} contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: 'Guest details',
          headerStyle: { backgroundColor: '#0B2E5C' },
          headerTintColor: '#fff',
        }}
      />

      <Text style={{ fontSize: 24, fontWeight: '800', color: '#0B2E5C' }}>{hotelName}</Text>
      {!!checkIn && !!checkOut && (
        <Text style={{ marginTop: 6, color: '#64748b' }}>{checkIn} → {checkOut}</Text>
      )}
      {!!price && (
        <Text style={{ marginTop: 6, color: '#0B2E5C', fontWeight: '700' }}>
          {currency} ${Number(price).toFixed(2)}
        </Text>
      )}

      <Text style={{ marginTop: 26, marginBottom: 8, fontWeight: '700', color: '#334155' }}>First name</Text>
      <TextInput value={firstName} onChangeText={setFirstName} autoCapitalize="words" style={inputStyle} />

      <Text style={labelStyle}>Last name</Text>
      <TextInput value={lastName} onChangeText={setLastName} autoCapitalize="words" style={inputStyle} />

      <Text style={labelStyle}>Email</Text>
      <TextInput value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" style={inputStyle} />

      <Text style={labelStyle}>Phone</Text>
      <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" style={inputStyle} />

      <TouchableOpacity
        onPress={submitPlaceholder}
        style={{ marginTop: 28, backgroundColor: '#0B2E5C', borderRadius: 12, paddingVertical: 16, alignItems: 'center' }}
      >
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>Review booking</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 14, paddingVertical: 12, alignItems: 'center' }}>
        <Text style={{ color: '#0B2E5C', fontWeight: '700' }}>Back to hotel</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const inputStyle = {
  borderWidth: 1,
  borderColor: '#cbd5e1',
  borderRadius: 10,
  paddingHorizontal: 14,
  paddingVertical: 12,
  fontSize: 16,
} as const;

const labelStyle = {
  marginTop: 16,
  marginBottom: 8,
  fontWeight: '700',
  color: '#334155',
} as const;
