import { useCallback, useEffect, useRef, useState } from 'react';
import type { MapViewController } from '@googlemaps/react-native-navigation-sdk';
import type { HotelMapItem } from '@/services/hotelApi';
import type { DbActivity } from '@/services/activityApi';
import type { BookedHotelState } from '@/services/bookedHotels';
import { hotelPin, activityPin, syncTourPins } from '@/services/tourMarkers';

type Options = {
  controller: MapViewController | null;
  ready: boolean;
  hotels: HotelMapItem[];
  activities?: DbActivity[];
  bookedHotels?: BookedHotelState;
};
/** Serialises native map operations and updates markers when price / booking state changes.
 * A missing route polyline never blocks pins. Reset after clearMapView(). */
export function useHotelMarkers({ controller, ready, hotels, activities = [], bookedHotels = {} }: Options) {
  const activeController = useRef<MapViewController | null>(null);
  const drawn = useRef(new Map<string, string>());
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (controller !== activeController.current) {
      activeController.current = controller;
      drawn.current.clear();
    }
  }, [controller]);

  useEffect(() => {
    if (!controller || !ready) return;
    let cancelled = false;
    const pins = [
      ...hotels.map(hotel => hotelPin(hotel, bookedHotels)),
      ...activities.map(activityPin),
    ];
    queue.current = queue.current.catch(() => {}).then(async () => {
      if (cancelled || activeController.current !== controller) return;
      await syncTourPins(controller, pins, drawn.current);
    }).catch((error) => console.error('Map pin synchronisation failed:', error));
    return () => { cancelled = true; };
  }, [controller, ready, hotels, activities, bookedHotels, revision]);

  const waitForMarkerUpdates = useCallback(() => queue.current.catch(() => {}), []);
  const resetAfterMapClear = useCallback(() => {
    drawn.current.clear();
    setRevision(n => n + 1);
  }, []);
  return { waitForMarkerUpdates, resetAfterMapClear };
}
