import { API_BASE_URL } from '@/lib/apiconfig';
import type { GpsPoint } from './hotelGeo';

export type HotelMapItem = GpsPoint & {
  code: string;
  name: string;
  categoryName: string;
  price: number | null;
  currency: string | null;
  rateKey: string | null;
  roomName: string | null;
  rateType: string | null;
  checkIn: string | null;
  checkOut: string | null;
  source: 'hotelbeds-content' | 'hotelbeds-availability';
  availabilityConfirmed: boolean;
  address?: string;
  city?: string;
  description?: string;
  imageUrls?: string[];
};

export type HotelDetail = HotelMapItem & {
  address: string;
  description: string;
  imageUrl: string | null;
  imageUrls?: string[];
  fullStars?: number;
  halfStars?: number;
};

export type TourHotelsResponse = {
  hotels: HotelMapItem[];
  tourHotelCount: number;
  limited: boolean;
  liveAvailabilityChecked: boolean;
  warning: string | null;
  checkIn: string;
  checkOut: string;
};

// This endpoint uses Hotelbeds-imported catalogue locations and a backend-cached
// availability search, NOT one remote API call per moving GPS position.
export async function getTourHotels(
  points: GpsPoint[], options?: { checkIn?: string; checkOut?: string; adults?: number },
): Promise<TourHotelsResponse> {
  const response = await fetch(`${API_BASE_URL}/api/hotels/tour/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ points, ...options }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? `Hotel search failed (${response.status})`);
  }
  return response.json();
}

export async function getHotelDetail(code: string): Promise<HotelDetail> {
  const response = await fetch(
    `${API_BASE_URL}/api/hotels/${encodeURIComponent(code)}/`
  );

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? `Could not load hotel (${response.status})`);
  }

  const data = await response.json();

  console.log("Raw hotel API response:", data);

  return {
    ...data,
    fullStars: data.fullStars ?? data.full_stars,
    halfStars: data.halfStars ?? data.half_stars,
  };
}
