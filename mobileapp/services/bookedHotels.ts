import { API_BASE_URL } from '@/lib/apiconfig';
import { loadReceivedBookings } from '@/lib/bookingStorage';

export type BookedHotelState = Record<string, 'booked' | 'demo'>;

/** Only IDs of bookings stored by this device are submitted to Django.
 * Django checks CONFIRMED status, not a deep-link's claimed success flag.
 */
export async function getBookedHotelStates(email: string | null | undefined): Promise<BookedHotelState> {
  const receipts = await loadReceivedBookings(email);
  const sessionIds = [...new Set(receipts.map(b => b.sessionId).filter((s): s is string =>
    typeof s === 'string' && s.startsWith('cs_')))].slice(0, 20);
  if (!sessionIds.length) return {};
  const response = await fetch(`${API_BASE_URL}/api/hotels/booking-status/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionIds }),
  });
  if (!response.ok) throw new Error(`Booking confirmation lookup failed (${response.status})`);
  const body = await response.json();
  const states: BookedHotelState = {};
  for (const item of body.hotels ?? []) {
    if (item?.code != null) states[String(item.code)] = item.demo ? 'demo' : 'booked';
  }
  return states;
}
