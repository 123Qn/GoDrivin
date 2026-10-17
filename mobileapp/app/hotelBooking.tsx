import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { loadGuestProfile } from '@/lib/guestProfile';
export default function HotelBookingPlaceholder() {
  const { hotelCode, hotelName, checkIn, checkOut, price, currency, roomName, address } = useLocalSearchParams<{
    hotelCode: string;
    hotelName: string;
    rateKey?: string;
    checkIn?: string;
    checkOut?: string;
    price?: string;
    roomName?: string;
    currency?: string;
    address?: string;
  }>();

  const { userInfo } = useAuth();
  const nameParts = userInfo?.name?.trim().split(/\s+/) ?? [];
  const [firstName, setFirstName] = useState(nameParts[0] ?? '');
  const [lastName, setLastName] = useState(nameParts.slice(1).join(' '));
  const [userAddress, setUserAddress] = useState('');
  const [email, setEmail] = useState(userInfo?.email ?? '');
  const [phone, setPhone] = useState('');

  // Fill the form with the details saved on the Profile page (DetailCard).
  // Only non-empty saved values replace what is already in the form.
  useEffect(() => {
    if (!userInfo?.email) return;
    let active = true;
    loadGuestProfile(userInfo.email)
      .then((saved) => {
        if (!active || !saved) return;
        if (saved.firstName) setFirstName(saved.firstName);
        if (saved.lastName) setLastName(saved.lastName);
        if (saved.email) setEmail(saved.email);
        if (saved.phone) setPhone(saved.phone);
        if (saved.address) setUserAddress(saved.address);
      })
      .catch((error) => console.log('Could not load saved profile:', error));
    return () => {
      active = false;
    };
  }, [userInfo?.email]);

  function submitPlaceholder() {
    if (!firstName.trim() || !lastName.trim() || !email.trim()) {
      Alert.alert('Missing details', 'Enter first name, last name and email.');
      return;
    }

    if (phone.trim() && !isValidPhone(phone)) {
      Alert.alert('Invalid phone', 'Enter a valid phone number, e.g. +61 412 345 678.');
      return;
    }

    router.push({
      pathname: '/stripeTest',
      params: {
        hotelCode: hotelCode ?? '',
        hotelName: hotelName ?? '',
        checkIn: checkIn ?? '',
        checkOut: checkOut ?? '',
        price: price ?? '',
        address: address ?? '',
        roomName: roomName ?? '',
        currency: currency ?? 'AUD',
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        userAddress: userAddress ?? '',
        email: email.trim(),
        phone: phone.replace(/[\s-]/g, ''), 
      },
    });
  }
  function sanitizePhone(value: string) {
    return value.replace(/[^\d+\s-]/g, '').replace(/(?!^)\+/g, '');
  }
  function isValidPhone(value: string) {
    const digits = value.replace(/[\s-]/g, '');
    return /^\+?\d{8,15}$/.test(digits);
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

      <Text style={labelStyle}>Address</Text>
      <TextInput value={userAddress} onChangeText={setUserAddress} autoCapitalize="words" placeholder="123 Main Street, Sydney NSW 2000" style={inputStyle} />     

      <Text style={labelStyle}>Email</Text>
      <TextInput value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" style={inputStyle} />

      <Text style={labelStyle}>Phone</Text>
      <TextInput
        value={phone}
        onChangeText={(text) => setPhone(sanitizePhone(text))}
        keyboardType="phone-pad"
        maxLength={20}
        placeholder="+61 412 345 678"
        style={inputStyle}
      />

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