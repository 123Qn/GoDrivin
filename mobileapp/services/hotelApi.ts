import { API_BASE_URL } from '@/lib/apiconfig';

export type HotelMapItem = {
  code: string;
  name: string;
  categoryName: string;
  latitude: number;
  longitude: number;
  price: number | null;
  currency: string | null;
  rateKey: string | null;
  roomName: string | null;
  rateType: string | null;
  checkIn: string | null;
  checkOut: string | null;
  source: 'hotelbeds' | 'local';
};

export type HotelDetail = HotelMapItem & {
  address: string;
  description: string;
  imageUrl: string | null;
  imageUrls?: string[];
};

export async function getNearbyHotels(
  latitude: number,
  longitude: number,
): Promise<HotelMapItem[]> {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    radius: '15',
    adults: '2',
  });

  const response = await fetch(`${API_BASE_URL}/api/hotels/nearby/?${params.toString()}`);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? `Could not load hotels (${response.status})`);
  }

  return response.json();
}

export async function getHotelDetail(
  code: string,
  checkIn?: string,
  checkOut?: string,
): Promise<HotelDetail> {
  const params = new URLSearchParams({ adults: '2' });
  if (checkIn) params.set('checkIn', checkIn);
  if (checkOut) params.set('checkOut', checkOut);

  const response = await fetch(
    `${API_BASE_URL}/api/hotels/${encodeURIComponent(code)}/?${params.toString()}`,
  );

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? `Could not load hotel (${response.status})`);
  }

  return response.json();
}
