
const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL;

if (!API_BASE_URL) {
  throw new Error(
    'EXPO_PUBLIC_API_BASE_URL is not set. Add it to your .env file (e.g. http://192.168.0.254:8000) and restart Metro.'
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

export async function fetchRoadTrips(): Promise<RoadTrip[]> {
  const response = await fetch(`${API_BASE_URL}/api/roadtrips/`);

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