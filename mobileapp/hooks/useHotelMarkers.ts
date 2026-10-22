import { useCallback, useEffect, useRef, useState } from 'react';
import type { MapViewController } from '@googlemaps/react-native-navigation-sdk';
import type { HotelMapItem } from '@/services/hotelApi';
import { hotelMarkerId, hotelMarkerImage, hotelPriceDescription } from '@/services/hotelMarkers';

type Options = {
  controller: MapViewController | null;
  ready: boolean;
  hotels: HotelMapItem[];
};

/**
 * Reconciles hotel markers without touching tour POIs or routing polylines.
 * Serialises native SDK calls; invalidates remembered IDs after clearMapView.
 */
export function useHotelMarkers({ controller, ready, hotels }: Options) {
  const activeController = useRef<MapViewController | null>(null);
  const drawnIds = useRef(new Set<string>());
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (controller !== activeController.current) {
      activeController.current = controller;
      drawnIds.current.clear();
    }
  }, [controller]);

  useEffect(() => {
    if (!controller || !ready) return;
    let cancelled = false;
    queue.current = queue.current.catch(() => {}).then(async () => {
      if (cancelled || activeController.current !== controller) return;
      const desired = new Set(hotels.map((hotel) => hotelMarkerId(hotel.code)));

      for (const id of Array.from(drawnIds.current)) {
        if (cancelled) return;
        if (!desired.has(id)) {
          try {
            await controller.removeMarker(id);
          } catch (error) {
            console.warn('Could not remove hotel marker', id, error);
          }
          drawnIds.current.delete(id);
        }
      }

      for (const hotel of hotels) {
        if (cancelled || activeController.current !== controller) return;
        const id = hotelMarkerId(hotel.code);
        if (drawnIds.current.has(id)) continue;
        const description = hotelPriceDescription(hotel);
        const image = hotelMarkerImage(hotel.price, hotel.currency);
        try {
          await controller.addMarker({
            id,
            position: { lat: hotel.latitude, lng: hotel.longitude },
            title: hotel.name,
            snippet: `${description} · tap for details`,
            ...(image ? { imgPath: image } : {}),
            anchor: { u: 0.5, v: 1 },
          });
          drawnIds.current.add(id);
        } catch (error) {
          console.warn(`Custom hotel marker unavailable for ${id}; using default`, error);
          try {
            await controller.addMarker({
              id,
              position: { lat: hotel.latitude, lng: hotel.longitude },
              title: hotel.name,
              snippet: description,
            });
            drawnIds.current.add(id);
          } catch (fallbackError) {
            console.warn(`Unable to draw hotel marker ${id}`, fallbackError);
          }
        }
      }
    }).catch((error) => console.error('Hotel marker sync failed', error));

    return () => { cancelled = true; };
  }, [controller, ready, hotels, revision]);

  /** Call *before* clearMapView(), after disabling marker updates. */
  const waitForMarkerUpdates = useCallback(() => queue.current.catch(() => {}), []);

  /** Call *after* clearMapView() so previously recorded IDs can be recreated. */
  const resetAfterMapClear = useCallback(() => {
    drawnIds.current.clear();
    setRevision((current) => current + 1);
  }, []);

  return { waitForMarkerUpdates, resetAfterMapClear };
}
