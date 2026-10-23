import { API_BASE_URL } from '@/lib/apiconfig';
import type { GpsPoint } from './hotelGeo';

export type DbActivity = GpsPoint & {
  id: number;
  name: string;
  description: string;
  price: number | null;
  currency: 'AUD';
  address: string;
  city: string;
  bookingAvailable: false;
  source: 'godrivin-db';
};

/** Demo data from GoDrivin's own Django Activity table; never calls Rezdy. */
export async function getTourActivities(points: GpsPoint[]): Promise<DbActivity[]> {
  const response = await fetch(`${API_BASE_URL}/api/activities/tour/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ points }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Activity search failed (${response.status})`);
  return (data.activities ?? []).filter((a: DbActivity) =>
    Number.isFinite(Number(a.latitude)) && Number.isFinite(Number(a.longitude))
  );
}
