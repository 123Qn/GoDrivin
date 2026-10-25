import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Stack, router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import ImageView from 'react-native-image-viewing';
import { useAuth } from '../context/AuthContext';
import {loadReceivedBookings, type ReceivedBooking} from '@/lib/bookingStorage';
import { getBookedHotelStates } from '@/services/bookedHotels';

import {
  getHotelDetail,
  type HotelDetail
} from '@/services/hotelApi';


// Fix the addresses returned by hotelbeds api (e.g. Main St, 26 -> 26 Main St)
function formatHotelAddress(address: string): string {
  // Remove extra spaces and standardise number ranges
  const cleaned = address
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/(\d)\s*-\s*(\d)/g, '$1-$2');

  // Check whether the address ends with ", number"
  // Supports numbers such as 88, 12A, and 218-224
  const match = cleaned.match(
    /^(.+?),\s*(\d+[A-Za-z]?(?:-\d+[A-Za-z]?)?)$/
  );

  // No trailing number: leave the address unchanged
  if (!match) {
    return cleaned;
  }

  const streetPart = match[1].trim();
  const trailingNumber = match[2];

  // Check whether the street already starts with a number
  const leadingMatch = streetPart.match(
    /^(\d+[A-Za-z]?(?:-\d+[A-Za-z]?)?)\s+(.+)$/
  );

  if (leadingMatch) {
    const leadingNumber = leadingMatch[1];
    const streetName = leadingMatch[2];

    // Same number appears twice: remove the duplicate
    if (leadingNumber === trailingNumber) {
      return streetPart;
    }

    // Example: "218 Katoomba Street, 218-224"
    // Keep the more complete number range
    if (
      trailingNumber.includes('-') &&
      trailingNumber.split('-')[0] === leadingNumber
    ) {
      return `${trailingNumber} ${streetName}`;
    }

    // Conflicting numbers: keep the original address
    return cleaned;
  }

  // Example: "Lurline Street, 88" -> "88 Lurline Street"
  return `${trailingNumber} ${streetPart}`;
}

// helper function for matching bookings
function bookingMatchesHotel(
  booking: ReceivedBooking,
  hotelCode: string,
  hotelName: string,
): boolean {
  // Prefer matching by the unique hotel code.
  if (booking.hotelCode) {
    return String(booking.hotelCode) === String(hotelCode);
  }

  // Fallback for bookings saved before hotelCode was added.
  return (
    booking.hotelName.trim().toLowerCase() ===
    hotelName.trim().toLowerCase()
  );
}

function getLocalApiDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}


export default function HotelDetailScreen() {
  const { hotelCode, checkIn, checkOut, hotelName, markerPrice, markerCurrency, rateKey, roomName } = useLocalSearchParams<{
    hotelCode: string;
    checkIn?: string;
    checkOut?: string;
    hotelName?: string;
    //hotelStars?: string;
    markerPrice?: string;
    markerCurrency?: string;
    rateKey?: string;
    roomName?: string;
  }>();

  const [hotel, setHotel] = useState<HotelDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [photoIndex, setPhotoIndex] = useState(0); // ADDED: which photo is showing
  const { width: screenWidth } = useWindowDimensions(); // ADDED: one photo = full screen width
  const { userInfo } = useAuth(); // used to find this user's saved bookings
  const [receivedBookings, setReceivedBookings] = useState<ReceivedBooking[]>([]);
  const [bookedState, setBookedState] = useState<'booked' | 'demo' | null>(null);
  const [bookingCheckLoading, setBookingCheckLoading] = useState(true);
  const [bookingCheckError, setBookingCheckError] = useState<string | null>(null);
  const [viewerVisible, setViewerVisible] = useState(false); // Added for image viewer
  const [viewerImageIndex, setViewerImageIndex] = useState(0);  // Added for image viewer


  useEffect(() => {
    let active = true;

    setLoading(true);
    setError(null);
    setPhotoIndex(0);

    if (!hotelCode) {
      setError('No hotel was selected');
      setLoading(false);
      return;
    }

    getHotelDetail(hotelCode)
      .then((data) => {

        if (active) {
          const currentDate = new Date();
          const nextDate = new Date(currentDate);
          nextDate.setDate(currentDate.getDate() + 1);

          const parsedPrice =
            markerPrice != null && markerPrice.trim() !== ''
              ? Number(markerPrice)
              : null;

          const validMarkerPrice =
            parsedPrice !== null &&
            Number.isFinite(parsedPrice) &&
            parsedPrice >= 0;

          setHotel({
            ...data,

            // Use the same price as the clicked marker
            price: validMarkerPrice ? parsedPrice : data.price,
            currency: validMarkerPrice ? (markerCurrency || 'AUD') : data.currency,
            rateKey: rateKey || null,
            roomName: roomName || null,
            checkIn: getLocalApiDate(currentDate),
            checkOut: getLocalApiDate(nextDate),
          });
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Could not load hotel'
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [hotelCode, markerPrice, markerCurrency, rateKey, roomName, checkIn, checkOut]);

  // Load confirmed bookings when the screen opens
  useFocusEffect(
    useCallback(() => {
      let active = true;

      setBookingCheckLoading(true);
      setBookingCheckError(null);
      setBookedState(null);
      setReceivedBookings([]);

      async function loadBookingDetails() {
        try {
          const [states, bookings] = await Promise.all([
            getBookedHotelStates(userInfo?.email),
            loadReceivedBookings(userInfo?.email),
          ]);

          if (!active) return;

          // The backend confirms which hotel codes have bookings.
          const status = states[String(hotelCode)] ?? null;

          setBookedState(status);
          setReceivedBookings(bookings);

        } catch (error) {
          console.warn(
            'Failed to load booking information:',
            error
          );

          if (active) {
            setBookingCheckError(
              'Unable to verify booking status. Please try again.'
            );
          }
        } finally {
          if (active) {
            setBookingCheckLoading(false);
          }
        }
      }

      void loadBookingDetails();

      return () => {
        active = false;
      };
    }, [hotelCode, userInfo?.email])
  );

  const header = {
    headerShown: true,
    headerTitle: hotelName || 'Hotel',
    headerStyle: { backgroundColor: '#0B2E5C' },
    headerTintColor: '#fff',
    headerTitleAlign: 'center' as const,
    headerLeft: () => (
      <TouchableOpacity
        onPress={() => router.back()}
        style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}
      >
        <Text style={{ color: '#fff', marginLeft: 4, fontWeight: '700' }}>Back</Text>
      </TouchableOpacity>
    ),
  };

  if (loading || bookingCheckLoading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }}>
        <Stack.Screen options={header} />
        <ActivityIndicator size="large" color="#0B2E5C" />
        <Text style={{ marginTop: 12, color: '#64748b' }}>Loading hotel and booking details…</Text>
      </View>
    );
  }

  if (error || !hotel) {
    return (
      <View style={{ flex: 1, padding: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }}>
        <Stack.Screen options={header} />
        <Text style={{ color: '#64748b', textAlign: 'center' }}>{error ?? 'Hotel not found.'}</Text>
        <TouchableOpacity
          onPress={() => router.back()}
          style={{ marginTop: 20, backgroundColor: '#0B2E5C', borderRadius: 10, paddingHorizontal: 20, paddingVertical: 12 }}
        >
          <Text style={{ color: '#fff', fontWeight: '700' }}>Back to navigation</Text>
        </TouchableOpacity>
      </View>
    );
  }

    const rawPrice = hotel.price;

    const numericPrice =
      hotel.price == null ? NaN : Number(hotel.price);

    const priceText =
      Number.isFinite(numericPrice) && numericPrice > 0
        ? `${hotel.currency ?? 'AUD'} ${numericPrice.toFixed(2)}`
        : 'Unable to get price.';

  
  // Get today's date
  const today = new Date();

  // Get tomorrow's date
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  // Format dates as DD/MM/YYYY
  const formatDate = (date: Date) => {
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();

    return `${day}/${month}/${year}`;
  };

  // Format dates as YYYY-MM-DD (for passing to stripe)
  const formatApiDate = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  };

  // Changed to fix errors with some hotels' images
  const rawPhotos = hotel.imageUrls?.length
    ? hotel.imageUrls
    : hotel.imageUrl
      ? [hotel.imageUrl]
      : [];
  const photos: string[] = [
    ...new Set(
      rawPhotos.filter(
        (url): url is string =>
          typeof url === 'string' &&
          /^https?:\/\/\S+$/i.test(url)
      )
    )
  ];

  async function handleContinue() {
    // Do not proceed if booking status has not been verified.
    if (bookingCheckLoading || bookingCheckError || bookedState) {
      Alert.alert(
        'Booking unavailable',
        'Please verify existing bookings before continuing.'
      );
      return;
    }

    const bookings = await loadReceivedBookings(userInfo?.email);

    const selectedCheckIn =
      hotel!.checkIn ?? formatApiDate(today);

    const selectedCheckOut =
      hotel!.checkOut ?? formatApiDate(tomorrow);

    const normalizeDate = (value: string): string => {
      const trimmed = value.trim();

      // Convert DD/MM/YYYY into YYYY-MM-DD.
      const match = trimmed.match(
        /^(\d{2})\/(\d{2})\/(\d{4})$/
      );

      return match
        ? `${match[3]}-${match[2]}-${match[1]}`
        : trimmed;
    };

    const alreadyBooked = bookings.some((booking) =>
      bookingMatchesHotel(
        booking,
        String(hotelCode),
        hotel!.name
      ) &&
      normalizeDate(booking.checkIn) === normalizeDate(selectedCheckIn) &&
      normalizeDate(booking.checkOut) === normalizeDate(selectedCheckOut)
    );

    if (alreadyBooked) {
      Alert.alert(
        'Already booked',
        'You already have a booking at this hotel for these dates.'
      );
      return;
    }

    router.push({
      pathname: '/hotelBooking',
      params: {
        hotelCode: hotel!.code,
        hotelName: hotel!.name,
        rateKey: hotel!.rateKey ?? '',
        checkIn: hotel!.checkIn ?? formatApiDate(today),
        checkOut: hotel!.checkOut ?? formatApiDate(tomorrow),
        price: hotel!.price == null ? '' : String(hotel!.price),
        currency: hotel!.currency ?? '',
        roomName: hotel!.roomName ?? '',
        address: hotel!.address
          ? formatHotelAddress(hotel!.address)
          : '', 
        city: hotel!.city,
        imageUrl: photos[0] ?? '', // Pass the hotel's first image to the booking screen
      },
    });
  }

  const viewerImages = photos.map((url) => ({
    uri: url,
  }));

  const matchingBookings = receivedBookings.filter((booking) =>
    bookingMatchesHotel(
      booking,
      String(hotelCode),
      hotel.name
    )
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <Stack.Screen options={header} />
      <SafeAreaView style={{ flex: 1 }} edges={['bottom']}>
        <ScrollView>
          {/* CHANGED: swipeable photo gallery instead of one photo */}
          {photos.length > 0 ? (
            <View>
              <ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={(e) =>
                  setPhotoIndex(Math.round(e.nativeEvent.contentOffset.x / screenWidth))
                }
              >

                {photos.map((url, index) => (
                  <TouchableOpacity
                    key={`${index}-${url}`}
                    activeOpacity={0.9}
                    onPress={() => {
                      setViewerImageIndex(index);
                      setViewerVisible(true);
                    }}
                  >
                    <Image
                      source={{ uri: url }}
                      style={{ width: screenWidth, height: 240 }}
                      resizeMode="cover"
                      onError={(event) => {
                        console.log(
                          `Failed to load image ${index + 1} for ${hotel.name}:`,
                          url,
                          event.nativeEvent.error
                        );
                      }}
                    />
                  </TouchableOpacity>
                ))}

              </ScrollView>

              {/* Photo counter, e.g. "2 / 8" */}
              {photos.length > 1 && (
                <View
                  style={{
                    position: 'absolute',
                    right: 12,
                    bottom: 12,
                    backgroundColor: 'rgba(0,0,0,0.55)',
                    borderRadius: 12,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>
                    {photoIndex + 1} / {photos.length}
                  </Text>
                </View>
              )}
            </View>
          ) : (
            <View style={{ height: 200, backgroundColor: '#e2e8f0', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="bed-outline" size={52} color="#64748b" />
            </View>
          )}
          <View style={{ padding: 20 }}>
            <Text style={{ fontSize: 25, fontWeight: '800', color: '#0B2E5C' }}>{hotel.name}</Text>
            

            {!!hotel.address && (
              <Text style={{ color: '#475569', marginTop: 10 }}>
                {formatHotelAddress(hotel.address)}{hotel.city ? `, ${hotel.city}` : ""}
              </Text>
            )}


            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>

              {/* Full stars */}
              {Array.from({ length: hotel.fullStars ?? 0 }).map((_, index) => (
                <Image
                  key={`full-${index}`}
                  source={require('../assets/stars/starFull.png')}
                  style={{ width: 18, height: 18 }}
                  resizeMode="contain"
                />
                
              ))}

              {/* Half stars */}
              {Array.from({ length: hotel.halfStars ?? 0 }).map((_, index) => (
                <Image
                  key={`half-${index}`}
                  source={require('../assets/stars/starHalf.png')}
                  style={{ width: 18, height: 18 }}
                  resizeMode="contain"
                />
              ))}



            </View>

            {!!hotel.description && (
              <Text style={{ color: '#475569', lineHeight: 22, marginTop: 20 }}>{hotel.description}</Text>
            )}




            {/* Conditional to either display booking info if this hotel has a booking, or the room selection UI elements */}

            {bookingCheckError ? (

              // Booking status couldn't be verified.
              <View
                style={{
                  marginTop: 20,
                  padding: 16,
                  borderRadius: 12,
                  backgroundColor: '#fef2f2',
                }}
              >
                <Text style={{ color: '#991b1b', fontWeight: '700' }}>
                  {bookingCheckError}
                </Text>
                <Text style={{ color: '#64748b', marginTop: 8 }}>
                  Please reopen this hotel to retry before making a new booking.
                </Text>
              </View>

            ) : bookedState ? (

              // Hotel has a confirmed booking.
              <View
                style={{
                  marginTop: 24,
                  padding: 18,
                  backgroundColor: '#f0fdf4',
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: '#86efac',
                }}
              >

                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    marginBottom: 10,
                  }}
                >
                  <Ionicons
                    name="checkmark-circle"
                    size={30}
                    color="#16a34a"
                    style={{ marginRight: 10 }}
                  />

                  <Text
                    style={{
                      fontSize: 20,
                      fontWeight: '800',
                      color: '#166534',
                      flex: 1,
                    }}
                  >
                    Booking confirmed!
                  </Text>
                </View>

                <Text
                  style={{
                    color: '#166534',
                    fontSize: 15,
                    marginBottom: 16,
                  }}
                >
                  {bookedState === 'demo'
                    ? 'Your demo booking has been recorded for this hotel.'
                    : "You've successfully made a booking for this hotel."}
                </Text>

                {matchingBookings.length > 0 ? (

                  matchingBookings.map((booking, index) => (

                    <View
                      key={booking.sessionId ?? booking.orderNumber ?? String(index)}
                      style={{
                        backgroundColor: '#fff',
                        borderRadius: 10,
                        padding: 16,
                        marginBottom: 12,
                      }}
                    >

                      <Text
                        style={{
                          fontSize: 17,
                          fontWeight: '800',
                          color: '#0B2E5C',
                          marginBottom: 12,
                        }}
                      >
                        Your booking details
                      </Text>

                      <Text style={{ color: '#334155', marginBottom: 8 }}>
                        <Text style={{ fontWeight: '700' }}>Room: </Text>
                        {booking.roomName || 'Not specified'}
                      </Text>

                      <Text style={{ color: '#334155', marginBottom: 8 }}>
                        <Text style={{ fontWeight: '700' }}>Check-in: </Text>
                        {booking.checkIn || 'Not specified'}
                      </Text>

                      <Text style={{ color: '#334155', marginBottom: 8 }}>
                        <Text style={{ fontWeight: '700' }}>Check-out: </Text>
                        {booking.checkOut || 'Not specified'}
                      </Text>

                      <Text style={{ color: '#334155', marginBottom: 8 }}>
                        <Text style={{ fontWeight: '700' }}>Total paid: </Text>
                        {booking.total || 'Not available'}
                      </Text>

                      <Text style={{ color: '#334155', marginBottom: 8 }}>
                        <Text style={{ fontWeight: '700' }}>Booking reference: </Text>
                        {booking.orderNumber || 'Not available'}
                      </Text>

                      {!!booking.hotelReference && (
                        <Text style={{ color: '#334155', marginBottom: 8 }}>
                          <Text style={{ fontWeight: '700' }}>
                            Hotelbeds reference:{' '}
                          </Text>
                          {booking.hotelReference}
                        </Text>
                      )}

                    </View>
                  ))

                ) : (

                  <Text style={{ color: '#166534' }}>
                    Your booking is confirmed, but the receipt details
                    could not be found in this device's saved bookings.
                  </Text>

                )}

              </View>

            ) : (

              <>
                {/* Room selection */}
                  <View style={{ marginTop: 18 }}>

                    <Text
                      style={{
                        fontSize: 18,
                        fontWeight: '800',
                        color: '#0B2E5C',
                        marginBottom: 12,
                      }}
                    >
                      Select a room:
                    </Text>

                    {/* Selected room */}
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'flex-start',
                        backgroundColor: '#fff7d6',
                        borderRadius: 12,
                        borderWidth: 2,
                        borderColor: '#0B2E5C',
                        padding: 14,
                      }}
                    >
                      <Ionicons
                        name="radio-button-on"
                        size={24}
                        color="#0B2E5C"
                        style={{ marginRight: 12, marginTop: 4 }}
                      />

                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            color: '#920000',
                            fontWeight: '700',
                            marginTop: 6,
                          }}
                        >
                          Exclusive offer!
                        </Text>
                        
                        <Text
                          style={{
                            color: '#0B2E5C',
                            fontWeight: '700',
                            marginTop: 6,
                          }}
                        >
                          {hotel.roomName ? hotel.roomName : 'Standard King, 2 Adults (demo room)'}
                        </Text>

                        <Text
                          style={{
                            fontSize: 18,
                            fontWeight: '800',
                            color: '#0B2E5C',
                          }}
                        >
                          {priceText}
                        </Text>

                        <Text style={{ color: '#475569', marginTop: 4 }}>
                          {hotel.rateKey ? "Hotelbeds availability rate" : "(Demo price)"}
                        </Text>

                        {/* Check-in/check-out dates. Today and tomorrow for demo purposes*/}
                        <Text style={{ color: '#475569', marginTop: 4 }}>
                          {hotel.checkIn ?? formatApiDate(today)} → {hotel.checkOut ?? formatApiDate(tomorrow)}
                        </Text>

                      </View>
                    </View>

                    {/* Disabled room option */}
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        backgroundColor: '#f1f5f9',
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: '#e2e8f0',
                        padding: 14,
                        marginTop: 10,
                        opacity: 0.65,
                      }}
                    >
                      <Ionicons
                        name="radio-button-off"
                        size={24}
                        color="#94a3b8"
                        style={{ marginRight: 12 }}
                      />

                      <Text
                        style={{
                          color: '#64748b',
                          fontWeight: '600',
                        }}
                      >
                        No other room types available
                      </Text>
                    </View>

                  </View>

                <TouchableOpacity
                  // disabled={!hotel.rateKey || hotel.price == null}  
                  onPress={handleContinue}
                  style={{ marginTop: 26, backgroundColor:  '#0B2E5C' , borderRadius: 12, paddingVertical: 16, alignItems: 'center' }}
                >
                  <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>Continue to booking</Text>
                </TouchableOpacity>

              </>

            )}

        
          </View>
        </ScrollView>
      </SafeAreaView>

      <ImageView
        images={viewerImages}
        imageIndex={viewerImageIndex}
        visible={viewerVisible}
        onRequestClose={() => setViewerVisible(false)}

        HeaderComponent={({ imageIndex }) => (
          <SafeAreaView edges={['top']}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 16,
                paddingVertical: 10,
                backgroundColor: 'rgba(0,0,0,0.5)',
              }}
            >
              {/* Empty space to centre the counter */}
              <View style={{ width: 40 }} />

              {/* Image counter */}
              <Text
                style={{
                  color: '#fff',
                  fontSize: 16,
                  fontWeight: '700',
                }}
              >
                {imageIndex + 1} / {viewerImages.length}
              </Text>

              {/* Close button */}
              <TouchableOpacity
                onPress={() => setViewerVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Close image viewer"
                style={{
                  width: 40,
                  height: 40,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons
                  name="close"
                  size={28}
                  color="#fff"
                />
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        )}
      />

    </View>
  );
}