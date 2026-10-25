import * as SecureStore from 'expo-secure-store';

// A booking the user has paid for, shown in the "Booking received" section of the profile.
export type ReceivedBooking = {
  sessionId?: string;       // Stripe checkout capability; kept only in device SecureStore
  orderNumber: string;        // Go Drivin booking reference, e.g. "H4CU0V4"
  hotelReference: string;     // Hotelbeds reference ("" for demo hotels)
  hotelCode?: string;
  hotelName: string;
  address: string;
  roomName: string;
  checkIn: string;
  checkOut: string;
  total: string;              // e.g. "AUD 250.00"
  receivedAt: string;         // when the payment was confirmed (ISO date)
};

// Details known before paying (saved on the payment screen)
type PendingBooking = Omit<ReceivedBooking, 'sessionId' | 'orderNumber' | 'hotelReference' | 'receivedAt'>;

const MAX_BOOKINGS = 10; // keep the list small: SecureStore values should stay small

// SecureStore keys may only contain letters, numbers, ".", "-" and "_"
function safeKey(text: string) {
  return text.replace(/[^A-Za-z0-9._-]/g, '_');
}

function listKey(email?: string | null) {
  return `bookings_${safeKey((email || 'guest').toLowerCase())}`;
}

function pendingKey(sessionId: string) {
  return `pending_booking_${safeKey(sessionId)}`;
}

// 1) Payment screen: remember what is being paid for, before opening Stripe
export async function savePendingBooking(sessionId: string, details: PendingBooking) {
  await SecureStore.setItemAsync(pendingKey(sessionId), JSON.stringify(details));
}

// 2) Success screen: once the backend says CONFIRMED, move it into the user's list
// `details` (from the success link) wins over what was saved on the payment screen.
export async function markBookingReceived(
  email: string | null | undefined,
  sessionId: string,
  orderNumber: string,
  hotelReference?: string,
  details: Partial<PendingBooking> = {},
) {
  const pendingText = await SecureStore.getItemAsync(pendingKey(sessionId));
  const saved: Partial<PendingBooking> = pendingText ? JSON.parse(pendingText) : {};
  const current = await loadReceivedBookings(email);
  // This can run twice for the same booking: keep what the first run already stored
  const existing = current.find((b) => b.orderNumber === orderNumber);
  const nonEmpty = (obj: object) => Object.fromEntries(Object.entries(obj).filter(([, v]) => !!v));
  const pending: Partial<PendingBooking> = { ...nonEmpty(existing ?? {}), ...nonEmpty(saved), ...nonEmpty(details) };

  const booking: ReceivedBooking = {
    sessionId,
    orderNumber,
    hotelCode: pending.hotelCode ?? '',
    // Demo hotels get "DEMO-..." from the backend: that is not a real hotel reference
    hotelReference:
      hotelReference && !hotelReference.startsWith('DEMO-') ? hotelReference : existing?.hotelReference ?? '',
    hotelName: pending.hotelName ?? '',
    address: pending.address ?? '',
    roomName: pending.roomName ?? '',
    checkIn: pending.checkIn ?? '',
    checkOut: pending.checkOut ?? '',
    total: pending.total ?? '',
    receivedAt: new Date().toISOString(),
  };

  // Newest first, no duplicates (the success screen can run more than once)
  const updated = [booking, ...current.filter((b) => b.orderNumber !== orderNumber)].slice(0, MAX_BOOKINGS);

  await SecureStore.setItemAsync(listKey(email), JSON.stringify(updated));
  await SecureStore.deleteItemAsync(pendingKey(sessionId));
}

// 3) Profile: read the user's received bookings
export async function loadReceivedBookings(email: string | null | undefined): Promise<ReceivedBooking[]> {
  try {
    const text = await SecureStore.getItemAsync(listKey(email));
    return text ? JSON.parse(text) : [];
  } catch {
    return [];
  }
}