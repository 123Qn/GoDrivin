import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Image, ScrollView, Text, TextInput, TouchableOpacity, View, KeyboardAvoidingView, Platform } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isValidPhoneNumber, parsePhoneNumberFromString } from 'libphonenumber-js/max';
import { useAuth } from '../context/AuthContext';
import { loadGuestProfile } from '@/lib/guestProfile';

import * as Crypto from 'expo-crypto'; // For google places API

const GOOGLE_KEY = process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY;

const NAVY = '#0B2E5C';
const YELLOW = '#FFBD00';
const MUTED = '#94A3B8';

// Letters (incl. accented), spaces, - and '
const NAME_REGEX = /^[A-Za-zÀ-ɏḀ-ỿ][A-Za-zÀ-ɏḀ-ỿ' .-]*$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

// "20/10/2026" -> Date (the format hotelDetail sends)
function parseDate(text?: string) {
  const [d, m, y] = (text ?? '').split('/').map(Number);
  return d && m && y ? new Date(y, m - 1, d) : null;
}

// "20/10/2026" -> "Tue, 20 Oct"
function prettyDate(text?: string) {
  const date = parseDate(text);
  return date
    ? date.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })
    : text ?? '';
}

function countNights(checkIn?: string, checkOut?: string) {
  const a = parseDate(checkIn);
  const b = parseDate(checkOut);
  if (!a || !b) return 1;
  return Math.max(1, Math.round((b.getTime() - a.getTime()) / 86_400_000));
}

// White card with a small title, used for each part of the form
function Section({ title, icon, children }: { title: string; icon: IconName; children: ReactNode }) {
  return (
    <View
      className="mt-5 rounded-2xl bg-white px-4 pb-4 pt-3.5"
      style={{ shadowColor: '#0B2E5C', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 }}
    >
      <View className="flex-row items-center">
        <View className="h-7 w-7 items-center justify-center rounded-full bg-[#0B2E5C]/10">
          <MaterialCommunityIcons name={icon} size={16} color={NAVY} />
        </View>
        <Text className="ml-2 font-gothic-bold text-[15px] text-[#0B2E5C]">{title}</Text>
      </View>
      {children}
    </View>
  );
}

// Input with an icon, a label and a red error message
function Field({
  label,
  icon,
  error,
  ...props
}: { label: string; icon: IconName; error?: string } & ComponentProps<typeof TextInput>) {
  const [focused, setFocused] = useState(false);
  const borderColor = error ? 'border-red-500' : focused ? 'border-[#0B2E5C]' : 'border-slate-200';

  return (
    <View className="mt-3.5">
      <Text className="mb-1.5 font-gothic-bold text-[12px] uppercase tracking-[0.6px] text-slate-500">{label}</Text>
      <View className={`flex-row items-center rounded-xl border bg-slate-50 px-3 ${borderColor}`}>
        <MaterialCommunityIcons name={icon} size={18} color={error ? '#EF4444' : focused ? NAVY : MUTED} />
        <TextInput
          className="ml-2 flex-1 py-3 font-gothic text-[15px] text-slate-800"
          placeholderTextColor={MUTED}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          {...props}
        />
      </View>
      {!!error && (
        <View className="mt-1 flex-row items-center">
          <MaterialCommunityIcons name="alert-circle-outline" size={13} color="#DC2626" />
          <Text className="ml-1 font-gothic text-[12px] text-red-600">{error}</Text>
        </View>
      )}
    </View>
  );
}

// Helper ffunction to extract Google Places address components
type AddressComponent = {
  longText?: string;
  shortText?: string;
  types: string[];
};
function getAddressComponent(
  components: AddressComponent[],
  type: string,
  short = false
): string {
  const component = components.find(c => c.types.includes(type));

  if (!component) return '';

  return short
    ? (component.shortText ?? component.longText ?? '')
    : (component.longText ?? component.shortText ?? '');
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
    city?: string;
    imageUrl?: string; // first hotel photo, sent by hotelDetail
  }>();

  const insets = useSafeAreaInsets();
  const { userInfo } = useAuth();
  const nameParts = userInfo?.name?.trim().split(/\s+/) ?? [];

  const [firstName, setFirstName] = useState(nameParts[0] ?? '');
  const [lastName, setLastName] = useState(nameParts.slice(1).join(' '));
  const [address, setAddress] = useState('');
  const [address2, setAddress2] = useState('');

  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postcode, setPostcode] = useState('');
  const [country, setCountry] = useState('');
  const [addressLoading, setAddressLoading] = useState(false);

  const [email, setEmail] = useState(userInfo?.email ?? '');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [imageFailed, setImageFailed] = useState(false);

  const [suggestions, setSuggestions] = useState<{ id: string; text: string }[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sessionToken = useRef<string | null>(null); // For google places API
  const lookupVersion = useRef(0);                  // For google places API

  const nights = countNights(params.checkIn, params.checkOut);
  const hasPrice = !!params.price && !Number.isNaN(Number(params.price));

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
    setSuggestions([]);

    // Invalidate results from older searches.
    const version = ++lookupVersion.current;

    if (text.trim().length < 3) {
      return;
    }

    // Start a new Google Autocomplete session when needed.
    sessionToken.current ??= Crypto.randomUUID();

    timer.current = setTimeout(() => {
      searchAddress(text, version);
    }, 400);
  }

  async function searchAddress(input: string, version: number) {
    try {
      const res = await fetch(
        'https://places.googleapis.com/v1/places:autocomplete',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': GOOGLE_KEY ?? '',
            'X-Goog-FieldMask':
              'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text',
          },
          body: JSON.stringify({
            input,
            sessionToken: sessionToken.current,
            languageCode: 'en',
            regionCode: 'au',
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error?.message ?? 'Address search failed');
      }

      // Ignore results if the user has since typed something else.
      if (version !== lookupVersion.current) return;

      const list = (data.suggestions ?? [])
        .filter((s: any) => s.placePrediction)
        .slice(0, 5)
        .map((s: any) => ({
          id: s.placePrediction.placeId,
          text: s.placePrediction.text.text,
        }));

      setSuggestions(list);
    } catch (err) {
      console.log('Address search failed:', err);
      if (version === lookupVersion.current) {
        setSuggestions([]);
      }
    }
  }

  async function pickSuggestion(suggestion: {
    id: string;
    text: string;
  }) {
    clearTimeout(timer.current);

    const version = ++lookupVersion.current;
    const token = sessionToken.current;

    // Next address search will use a new session.
    sessionToken.current = null;

    setSuggestions([]);
    setAddress(suggestion.text);
    setAddressLoading(true);

    try {
      const url =
        `https://places.googleapis.com/v1/places/${encodeURIComponent(suggestion.id)}` +
        (token ? `?sessionToken=${encodeURIComponent(token)}` : '');

      const res = await fetch(url, {
        headers: {
          'X-Goog-Api-Key': GOOGLE_KEY ?? '',
          'X-Goog-FieldMask': 'addressComponents,formattedAddress',
        },
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error?.message ?? 'Could not retrieve address');
      }

      if (version !== lookupVersion.current) return;

      const components: AddressComponent[] = data.addressComponents ?? [];

      const streetNumber = getAddressComponent(
        components, 'street_number'
      );

      const streetName = getAddressComponent(
        components, 'route'
      );

      // Address line 1: "40 Example Street"
      const streetAddress = [streetNumber, streetName]
        .filter(Boolean)
        .join(' ');

      setAddress(streetAddress);

      // Address line 2: preserve a unit already entered manually.
      const unit = getAddressComponent(components, 'subpremise');
      setAddress2(previous => previous || unit);

      // Suburb / town / city
      setCity(
        getAddressComponent(components, 'locality') ||
        getAddressComponent(components, 'postal_town') ||
        getAddressComponent(components, 'sublocality_level_1')
      );

      // NSW, VIC, QLD, etc.
      setState(
        getAddressComponent(
          components,
          'administrative_area_level_1',
          true
        )
      );

      // Postcode
      setPostcode(
        getAddressComponent(components, 'postal_code')
      );

      // Country name, e.g. Australia
      setCountry(
        getAddressComponent(components, 'country')
      );

      setErrors(previous => ({
        ...previous,
        address: '',
      }));

    } catch (err) {
      console.log('Place Details failed:', err);

      if (version === lookupVersion.current) {
        setAddress('');
        setErrors(previous => ({
          ...previous,
          address: 'Could not load the address. Please enter it manually.',
        }));
      }
    } finally {
      if (version === lookupVersion.current) {
        setAddressLoading(false);
      }
    }
  }


  // ----- Validate the form and go to payment -----

  function validate() {
    const e: Record<string, string> = {};
    if (!NAME_REGEX.test(firstName.trim())) e.firstName = 'Enter a valid first name.';
    if (!NAME_REGEX.test(lastName.trim())) e.lastName = 'Enter a valid last name.';
    if (address.trim().length < 5)
      e.address = 'Enter your street address.';
    if (!city.trim())
      e.city = 'Enter your suburb or city.';
    if (!state.trim())
      e.state = 'Enter your state or territory.';
    if (!postcode.trim())
      e.postcode = 'Enter your postcode.';
    else if (
      country.trim().toLowerCase() === 'australia' &&
      !/^\d{4}$/.test(postcode.trim())
    )
      e.postcode = 'Enter a valid 4-digit Australian postcode.';
    if (!country.trim())
      e.country = 'Enter your country.';
        if (!EMAIL_REGEX.test(email.trim())) e.email = 'Enter a valid email.';
        if (!isValidPhoneNumber(phone, 'AU')) e.phone = 'Enter a valid phone, e.g. 0246 123 456.';
        return e;
      }

  function submit() {
    if (addressLoading) return; // prevent submission if the Place Details request is still loading

    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) return; // stop if there are errors

    router.push({
      pathname: '/stripeTest',
      params: {
        ...params, // pass hotel info through unchanged
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        // Join address fields into one line
        userAddress: [
          address2.trim(),
          address.trim(),
          city.trim(),
          state.trim(),
          postcode.trim(),
          country.trim(),
        ].filter(Boolean).join(', '),
        email: email.trim().toLowerCase(),
        // "0412 345 678" -> "+61412345678"
        phone: parsePhoneNumberFromString(phone, 'AU')?.number ?? phone,
      },
    });
  }

  return (
    <View className="flex-1 bg-[#F4F6FA]">
      <Stack.Screen options={{ headerShown: false }} />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingBottom: 130 + insets.bottom }}
          keyboardShouldPersistTaps="handled"
        >
          {/* ----- Hotel photo ----- */}
          <View style={{ height: 250 + insets.top }} className="bg-slate-300">
            <Image
              source={
                params.imageUrl && !imageFailed
                  ? { uri: params.imageUrl }
                  : require('@/assets/images/hero.png') // fallback when the hotel has no photo
              }
              onError={() => setImageFailed(true)}
              className="h-full w-full"
              resizeMode="cover"
            />
            {/* Darker towards the bottom so the white text is readable on any photo */}
            <View className="absolute inset-0 bg-black/15" />
            <View className="absolute bottom-0 left-0 right-0 h-32 bg-black/35" />

            {/* Back arrow */}
            <TouchableOpacity
              onPress={() => router.back()}
              className="absolute left-4 h-10 w-10 items-center justify-center rounded-full bg-white/90"
              style={{ top: insets.top + 8 }}
              accessibilityLabel="Back to hotel"
            >
              <MaterialCommunityIcons name="arrow-left" size={22} color={NAVY} />
            </TouchableOpacity>

            <View className="absolute bottom-12 left-5 right-5">
              <Text className="font-gothic-bold text-[24px] leading-[30px] text-white" numberOfLines={2}>
                {params.hotelName}
              </Text>
              {!!params.address && (
                <View className="mt-1.5 flex-row items-center">
                  <MaterialCommunityIcons name="map-marker" size={14} color="#fff" />
                  <Text className="ml-1 flex-1 font-gothic text-[13px] text-white/90" numberOfLines={1}>
                    {[params.address, params.city].filter(Boolean).join(', ')}
                  </Text>
                </View>
              )}
            </View>

          </View>

          <View className="px-4">
            {/* ----- Stay summary (overlaps the photo) ----- */}
            <View
              className="-mt-8 rounded-2xl bg-white p-4"
              style={{ shadowColor: '#0B2E5C', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 5 }}
            >
              <View className="flex-row items-center">
                <View className="flex-1">
                  <Text className="font-gothic text-[11px] uppercase tracking-[0.6px] text-slate-400">Check-in</Text>
                  <Text className="mt-0.5 font-gothic-bold text-[15px] text-[#0B2E5C]">{prettyDate(params.checkIn)}</Text>
                </View>

                <View className="items-center px-2">
                  <View className="rounded-full bg-[#FFBD00]/20 px-2.5 py-1">
                    <Text className="font-gothic-bold text-[11px] text-[#8A6500]">
                      {nights} night{nights > 1 ? 's' : ''}
                    </Text>
                  </View>
                  <MaterialCommunityIcons name="arrow-right" size={16} color={MUTED} style={{ marginTop: 2 }} />
                </View>

                <View className="flex-1 items-end">
                  <Text className="font-gothic text-[11px] uppercase tracking-[0.6px] text-slate-400">Check-out</Text>
                  <Text className="mt-0.5 font-gothic-bold text-[15px] text-[#0B2E5C]">{prettyDate(params.checkOut)}</Text>
                </View>
              </View>

              <View className="my-3.5 h-px bg-slate-100" />

              <View className="flex-row flex-wrap items-center">
                {!!params.roomName && (
                  <View className="mb-1 mr-2 flex-row items-center rounded-full bg-slate-100 px-3 py-1.5">
                    <MaterialCommunityIcons name="bed-outline" size={14} color={NAVY} />
                    <Text className="ml-1.5 font-gothic text-[12px] text-[#0B2E5C]" numberOfLines={1}>
                      {params.roomName}
                    </Text>
                  </View>
                )}

                <View className="mb-1 flex-row items-center rounded-full bg-slate-100 px-3 py-1.5">
                  <MaterialCommunityIcons name="account-multiple-outline" size={14} color={NAVY} />
                  <Text className="ml-1.5 font-gothic text-[12px] text-[#0B2E5C]">2 Adults</Text>
                </View>
              </View>
            </View>

            {/* ----- Form ----- */}
            <Section title="Personal details" icon="account-outline">
              <Field
                label="First name"
                icon="account-outline"
                value={firstName}
                onChangeText={setFirstName}
                error={errors.firstName}
                autoComplete="given-name"
              />
              <Field
                label="Last name"
                icon="account-outline"
                value={lastName}
                onChangeText={setLastName}
                error={errors.lastName}
                autoComplete="family-name"
              />
            </Section>

            <Section title="Contact details" icon="card-account-mail-outline">
              <Field
                label="Email"
                icon="email-outline"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                error={errors.email}
              />
              <Text className="mt-2 font-gothic text-[12px] text-slate-400">
                We'll send your booking confirmation to this email.
              </Text>
              <Field
                label="Phone"
                icon="phone-outline"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                placeholder="0412 345 678"
                autoComplete="tel"
                error={errors.phone}
              />
            </Section>


            <Section title="Home address" icon="home-outline">

              {/* Street address with Google Autocomplete */}
              <Field
                label="Address line 1"
                icon="map-marker-outline"
                value={address}
                onChangeText={onAddressChange}
                placeholder="Start typing your street address…"
                autoCorrect={false}
                error={errors.address}
              />

              {/* Google address suggestions */}
              {suggestions.length > 0 && (
                <View className="mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white">

                  {suggestions.map((s) => (
                    <TouchableOpacity
                      key={s.id}
                      onPress={() => pickSuggestion(s)}
                      className="flex-row items-center border-b border-slate-100 px-3 py-3"
                    >
                      <MaterialCommunityIcons
                        name="map-marker-outline"
                        size={16}
                        color={MUTED}
                      />

                      <Text className="ml-2 flex-1 font-gothic text-[14px] text-[#0B2E5C]">
                        {s.text}
                      </Text>
                    </TouchableOpacity>
                  ))}

                  <Text className="px-3 py-1.5 text-right font-gothic text-[10px] text-slate-400">
                    Powered by Google
                  </Text>
                </View>
              )}

              {addressLoading && (
                <Text className="mt-2 font-gothic text-[12px] text-slate-500">
                  Loading address details...
                </Text>
              )}

              {/* Apartment / unit */}
              <Field
                label="Address line 2 (optional)"
                icon="office-building-outline"
                value={address2}
                onChangeText={setAddress2}
                placeholder="Apartment, unit, floor…"
              />

              {/* Suburb / city */}
              <Field
                label="Suburb / Town / City"
                icon="city-variant-outline"
                value={city}
                onChangeText={setCity}
                placeholder="e.g. Sydney"
                error={errors.city}
              />

              {/* State */}
              <Field
                label="State / Territory"
                icon="map-outline"
                value={state}
                onChangeText={setState}
                placeholder="e.g. NSW"
                error={errors.state}
              />

              {/* Postcode */}
              <Field
                label="Postcode"
                icon="mailbox-outline"
                value={postcode}
                onChangeText={setPostcode}
                placeholder="e.g. 2000"
                keyboardType="number-pad"
                error={errors.postcode}
              />

              {/* Country */}
              <Field
                label="Country"
                icon="earth"
                value={country}
                onChangeText={setCountry}
                placeholder="e.g. Australia"
                error={errors.country}
              />

            </Section>


            <View className="mt-5 flex-row items-center justify-center">
              <MaterialCommunityIcons name="lock-outline" size={14} color={MUTED} />
              <Text className="ml-1 font-gothic text-[12px] text-slate-400">
                Secure payment with Stripe on the next step
              </Text>
            </View>
          </View>
        </ScrollView>

      </KeyboardAvoidingView>


      {/* ----- Sticky total + button ----- */}
      <View
        className="absolute bottom-0 left-0 right-0 flex-row items-center border-t border-slate-100 bg-white px-5 pt-3"
        style={{ paddingBottom: insets.bottom + 12, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, elevation: 12 }}
      >
        <View className="flex-1">
          <Text className="font-gothic text-[12px] text-slate-400">
            Total · {nights} night{nights > 1 ? 's' : ''}
          </Text>
          <Text className="font-gothic-bold text-[22px] text-[#0B2E5C]">
            {hasPrice ? `${params.currency ?? ''} $${Number(params.price).toFixed(2)}` : '—'}
          </Text>
        </View>

        <TouchableOpacity
          onPress={submit}
          className="flex-row items-center rounded-full px-6 py-3.5"
          style={{ backgroundColor: YELLOW }}
        >
          <Text className="font-gothic-bold text-[15px] text-[#0B2E5C]">Review booking</Text>
          <MaterialCommunityIcons name="arrow-right" size={18} color={NAVY} style={{ marginLeft: 6 }} />
        </TouchableOpacity>
      </View>
    </View>
  );
}