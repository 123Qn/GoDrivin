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

  // Changing this forces native markers to be recreated.
  refreshKey?: number;
};

/**
 * Serialises native map operations and updates markers when
 * price / booking state changes.
 *
 * A missing route polyline never blocks pins.
 * Reset after clearMapView().
 */
export function useHotelMarkers({
  controller,
  ready,
  hotels,
  activities = [],
  bookedHotels = {},
  refreshKey = 0,
}: Options) {

  const activeController = useRef<MapViewController | null>(null);
  const drawn = useRef(new Map<string, string>());
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [revision, setRevision] = useState(0);

  // Rremember the most recently processed refresh request.
  const lastRefreshKey = useRef(refreshKey);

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

    queue.current = queue.current
      .catch(() => {})
      .then(async () => {
        if (cancelled || activeController.current !== controller) return;

        // Force markers to be recreated when returning
        // to the navigation map.
        if (lastRefreshKey.current !== refreshKey) {

          // Remove surviving markers from the native map.
          // These keys must be the IDs used by addMarker().
          const oldIds = [...drawn.current.keys()];

          for (const id of oldIds) {
            if (cancelled || activeController.current !== controller) return;

            try {
              await controller.removeMarker(id);
            } catch {
              // Marker may already have been removed by the SDK.
            }
          }

          // Forget the previously drawn markers so that
          // syncTourPins() adds them again.
          drawn.current.clear();
        }

        if (cancelled || activeController.current !== controller) return;

        // Existing marker synchronisation.
        await syncTourPins(controller, pins, drawn.current);

        // Record the successfully processed refresh.
        if (!cancelled) {
          lastRefreshKey.current = refreshKey;
        }
      })
      .catch((error) =>
        console.error('Map pin synchronisation failed:', error)
      );

    return () => {
      cancelled = true;
    };

  }, [
    controller,
    ready,
    hotels,
    activities,
    bookedHotels,
    revision,
    refreshKey, 
  ]);

  const waitForMarkerUpdates = useCallback(
    () => queue.current.catch(() => {}),
    []
  );

  const resetAfterMapClear = useCallback(() => {
    drawn.current.clear();
    setRevision(n => n + 1);
  }, []);

  return { waitForMarkerUpdates, resetAfterMapClear };
}
