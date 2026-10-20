import polyline from '@mapbox/polyline';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL;

if (!API_BASE_URL) {
  throw new Error(
    'Missing API_URL'
  );
}

export type PointOfInterest = {
  name: string;
  description: string;
  latitude: number;
  longitude: number;
};

export type RoadTrip = {
  name: string;
  region: string;
  description: string;
  pointsOfInterest: PointOfInterest[];
};

export async function fetchRoadTrips(selectedRegionId: string): Promise<RoadTrip[]> {
  const response = await fetch(`${API_BASE_URL}/api/roadtrips/?selectedRegionId=${encodeURIComponent(selectedRegionId)}`);

  if (!response.ok) {
    throw new Error(`Failed to load road trips (status ${response.status})`);
  }

  return response.json();
}

// Turns a road trip's name into the same slug format used for selectedRegionId
// on the FE (e.g. "Blue Mountains" -> "blue-mountains"), so we can match a
// RoadTrip row to the region the user tapped on the sub-map.
export function slugifyRegionName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, '-');
}

export type LatLng = { latitude: number; longitude: number };

export async function fetchRoutePolyline(
  origin: LatLng,
  destination: LatLng,
  intermediates: LatLng[] = [],
): Promise<{ latitude: number; longitude: number }[]> {
  const response = await fetch(
    `${process.env.EXPO_PUBLIC_API_URL}/api/route-polyline/`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ origin, destination, intermediates }),
    }
  );

  if (!response.ok) {
     const errorText = await response.text();
    console.log('Route fetch failed:', response.status, errorText); // add this
    throw new Error(`Failed to fetch route (status ${response.status})`);
  }

  const data = await response.json();
  const encoded = data?.routes?.[0]?.polyline?.encodedPolyline;
  if (!encoded) {
    throw new Error('Google Routes returned no polyline');
  }

  const decoded = polyline.decode(encoded);
  return decoded.map(([latitude, longitude]) => ({ latitude, longitude }));
}