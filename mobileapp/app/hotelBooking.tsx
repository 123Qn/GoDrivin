import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { isValidPhoneNumber, parsePhoneNumberFromString } from 'libphonenumber-js/max';
import { useAuth } from '../context/AuthContext';
import { loadGuestProfile } from '@/lib/guestProfile';

const GOOGLE_KEY = process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY;

// Letters (incl. accented), spaces, - and '
const NAME_REGEX = /^[A-Za-z\u00C0-\u024F\u1E00-\u1EFF][A-Za-z\u00C0-\u024F\u1E00-\u1EFF' .-]*$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Input with a label and a red error message
function Field({ label, error, ...props }: { label: string; error?: string } & ComponentProps<typeof TextInput>) {
  return (
    <View className="mt-4">
      <Text className="mb-2 font-bold text-slate-700">{label}</Text>
      <TextInput
        className={`border rounded-[10px] px-3.5 py-3 text-base ${error ? 'border-red-600' : 'border-slate-300'}`}
        {...props}
      />
      {!!error && <Text className="mt-1 text-[13px] text-red-600">{error}</Text>}
    </View>
  );
}

export default function HotelBooking() {
  // Hotel info from the previous screen
  const params = useLocalSearchParams<{
    hotelCode?: string;
    hotelName?: string;
    roomName?: string;
    checkIn?: string;
    checkOut?: string;
    price?: string;
    currency?: string;
    address?: string;
  }>();

  const { userInfo } = useAuth();
  const nameParts = userInfo?.name?.trim().split(/\s+/) ?? [];

  const [firstName, setFirstName] = useState(nameParts[0] ?? '');
  const [lastName, setLastName] = useState(nameParts.slice(1).join(' '));
  const [address, setAddress] = useState('');
  const [address2, setAddress2] = useState('');
  const [email, setEmail] = useState(userInfo?.email ?? '');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [suggestions, setSuggestions] = useState<{ id: string; text: string }[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Pre-fill details saved on the Profile page
  useEffect(() => {
    if (!userInfo?.email) return;
    loadGuestProfile(userInfo.email)
      .then((saved) => {
        if (!saved) return;
        if (saved.firstName) setFirstName(saved.firstName);
        if (saved.lastName) setLastName(saved.lastName);
        if (saved.email) setEmail(saved.email);
        if (saved.phone) setPhone(saved.phone);
        if (saved.address) setAddress(saved.address);
      })
      .catch((err) => console.log('Could not load saved profile:', err));
  }, [userInfo?.email]);

  // ----- Google address suggestions -----

  function onAddressChange(text: string) {
    setAddress(text);
    clearTimeout(timer.current);

    if (text.trim().length < 3) {
      setSuggestions([]);
      return;
    }

    // Wait until the user stops typing for 0.4s before calling Google
    timer.current = setTimeout(() => searchAddress(text), 400);
  }

  async function searchAddress(input: string) {
    try {
      const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': GOOGLE_KEY ?? '' },
        body: JSON.stringify({ input }),
      });
      const data = await res.json();

      if (data.error) {
        console.log('Google Places error:', data.error.message);
        return;
      }

      const list = (data.suggestions ?? [])
        .filter((s: any) => s.placePrediction)
        .slice(0, 5)
        .map((s: any) => ({ id: s.placePrediction.placeId, text: s.placePrediction.text.text }));

      setSuggestions(list);
    } catch (err) {
      console.log('Address search failed:', err);
    }
  }

  function pickSuggestion(text: string) {
    clearTimeout(timer.current);
    setAddress(text);
    setSuggestions([]);
  }

  // ----- Validate the form and go to payment -----

  function validate() {
    const e: Record<string, string> = {};
    if (!NAME_REGEX.test(firstName.trim())) e.firstName = 'Enter a valid first name.';
    if (!NAME_REGEX.test(lastName.trim())) e.lastName = 'Enter a valid last name.';
    if (address.trim().length < 5) e.address = 'Enter your address.';
    if (!EMAIL_REGEX.test(email.trim())) e.email = 'Enter a valid email.';
    if (!isValidPhoneNumber(phone, 'AU')) e.phone = 'Enter a valid phone, e.g. 0412 345 678.';
    return e;
  }

  function submit() {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) return; // stop if there are errors

    router.push({
      pathname: '/stripeTest',
      params: {
        ...params, // pass hotel info through unchanged
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        // Join both address lines, e.g. "Unit 5, 123 Main St, Sydney NSW"
        userAddress: [address2.trim(), address.trim()].filter(Boolean).join(', '),
        email: email.trim().toLowerCase(),
        // "0412 345 678" -> "+61412345678"
        phone: parsePhoneNumberFromString(phone, 'AU')?.number ?? phone,
      },
    });
  }

  return (
    <ScrollView
      className="flex-1 bg-white"
      contentContainerClassName="p-5 pb-10"
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen
        options={{
          headerShown: true,
          title: 'Guest details',
          headerStyle: { backgroundColor: '#0B2E5C' },
          headerTintColor: '#fff',
        }}
      />

      {/* Booking summary */}
      <Text className="text-2xl font-extrabold text-[#0B2E5C]">{params.hotelName}</Text>
      {!!params.address && (
        <Text className=" text-sm mt-1 text-slate-500">{params.address}</Text>
      )}
      {!!params.roomName && (
        <Text className="mt-1.5 font-semibold text-slate-700">{params.roomName}, 2 Adults</Text>
      )}
      {!!params.checkIn && (
        <Text className="mt-1.5 text-slate-500">{params.checkIn} → {params.checkOut}</Text>
      )}
      {!!params.price && (
        <Text className="mt-1.5 font-bold text-[#0B2E5C]">
          {params.currency} ${Number(params.price).toFixed(2)}
        </Text>
      )}

      {/* Form */}
      <Field label="First name" value={firstName} onChangeText={setFirstName} error={errors.firstName} />
      <Field label="Last name" value={lastName} onChangeText={setLastName} error={errors.lastName} />

      <Field
        label="Address line 1"
        value={address}
        onChangeText={onAddressChange}
        placeholder="Start typing your address…"
        autoCorrect={false}
        error={errors.address}
      />
      {suggestions.length > 0 && (
        <View className="mt-1.5 border border-slate-300 rounded-[10px]">
          {suggestions.map((s) => (
            <TouchableOpacity key={s.id} onPress={() => pickSuggestion(s.text)} className="p-3 border-b border-slate-200">
              <Text className="text-[#0B2E5C]">{s.text}</Text>
            </TouchableOpacity>
          ))}
          <Text className="p-1.5 text-right text-[11px] text-slate-400">Powered by Google</Text>
        </View>
      )}

      <Field
        label="Address line 2 (optional)"
        value={address2}
        onChangeText={setAddress2}
        placeholder="Apartment, unit, floor…"
      />
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        error={errors.email}
      />
      <Field
        label="Phone"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        placeholder="0412 345 678"
        error={errors.phone}
      />

      <TouchableOpacity onPress={submit} className="mt-7 items-center rounded-xl bg-[#0B2E5C] py-4">
        <Text className="text-base font-extrabold text-white">Review booking</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={() => router.back()} className="mt-3.5 items-center py-3">
        <Text className="font-bold text-[#0B2E5C]">Back to hotel</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}