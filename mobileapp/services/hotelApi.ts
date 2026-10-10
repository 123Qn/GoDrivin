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
  source: 'database';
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

// To get hotels from database instead of directly from API call
type DatabaseHotel = {
  code: number | string;
  name: string;
  latitude: number | string | null;
  longitude: number | string | null;
  category_name?: string;
};

type AllHotelsResponse = {
  hotels: DatabaseHotel[];
};

export async function getDatabaseHotels(): Promise<HotelMapItem[]> {
  const response = await fetch(`${API_BASE_URL}/api/hotel-map-locations/`);

  if (!response.ok) {
    throw new Error(
      `Could not load database hotels (${response.status})`
    );
  }

  const data: AllHotelsResponse = await response.json();

  return data.hotels
    .map((hotel): HotelMapItem => ({
      code: String(hotel.code),
      name: hotel.name,
      categoryName: hotel.category_name ?? '',
      latitude: Number(hotel.latitude),
      longitude: Number(hotel.longitude),
      price: Math.floor(Math.random() * 201) + 200,
      currency: 'AUD',
      rateKey: null,
      roomName: null,
      rateType: null,
      checkIn: null,
      checkOut: null,
      source: 'local',
    }))
    .filter(
      (hotel) =>
        Number.isFinite(hotel.latitude) &&
        Number.isFinite(hotel.longitude) &&
        hotel.latitude >= -90 &&
        hotel.latitude <= 90 &&
        hotel.longitude >= -180 &&
        hotel.longitude <= 180
    );
}

// --------------------------------------------------------------------

type DatabaseHotelImage = {
  path?: string | null;
};

type DatabaseHotelDetail = {
  code: number | string;
  name: string;
  latitude: number | string | null;
  longitude: number | string | null;

  description?: string | null;
  address?: string | null;
  category_name?: string | null;

  images?: DatabaseHotelImage[];
};

// For hotelDetail.tsx
export async function getDatabaseHotelDetail(
  code: string
): Promise<HotelDetail> {

  const response = await fetch(
    `${API_BASE_URL}/api/hotel-details/${encodeURIComponent(code)}/`
  );

  if (!response.ok) {
    throw new Error(
      `Could not load database hotel (${response.status})`
    );
  }

  const data: DatabaseHotelDetail = await response.json();

  // Convert stored Hotelbeds image paths into usable image URLs.
  const imageUrls = (data.images ?? [])
    .map((image) => image.path)
    .filter((path): path is string => Boolean(path))
    .map((path) =>
      path.startsWith('https://') || path.startsWith('http://')
        ? path
        : `https://photos.hotelbeds.com/giata/bigger/${path.replace(/^\/+/, '')}`
    );

    

  return {
    code: String(data.code),
    name: data.name,
    categoryName: data.category_name ?? '',
    latitude: Number(data.latitude),
    longitude: Number(data.longitude),

    address: data.address ?? '',
    description: data.description ?? '',

    imageUrl: imageUrls[0] ?? null,
    imageUrls,

    // Remove this?
    // Demonstration price
    // price: 205.05,
    // currency: 'AUD',

    // No live booking availability is being requested
    rateKey: null,
    roomName: null,
    rateType: null,
    checkIn: null,
    checkOut: null,

    source: 'local',
  };
}