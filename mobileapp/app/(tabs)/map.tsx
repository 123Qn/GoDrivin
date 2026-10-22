import { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import {
  MapView,
  type MapViewController,
  type Marker,
} from '@googlemaps/react-native-navigation-sdk';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchRoutePolyline, type LatLng } from '@/services/adventureStages';


// Points coming from Adventure
type IncomingPoint = {
  name: string;
  latitude: number;
  longitude: number;
};

export default function Map() {
  const insets = useSafeAreaInsets();

  const { tripName, points, stageId, label } = useLocalSearchParams<{
    tripName?: string;
    points?: string;
    stageId?: string;
    label?: string;
  }>();

  const [mapViewController, setMapViewController] =
    useState<MapViewController | null>(null);

  const [mapReady, setMapReady] = useState(false);

  // Parse the points param into a real coordinate array
  const incomingPoints: IncomingPoint[] = useMemo(() => {
    if (!points) return [];

    try {
      const parsed = JSON.parse(points);

      if (Array.isArray(parsed)) {
        return parsed;
      }

      return [];
    } catch (err) {
      console.log('Failed to parse points param:', err);
      return [];
    }
  }, [points]);

  console.log('Incoming points from Adventure:', incomingPoints);

  const [routeCoords, setRouteCoords] = useState<LatLng[]>([]);




  // Back button to Adventure detail, with the original stageId/label
  function handleBackToAdventure() {
    router.navigate({
      pathname: '/adventureDetail',
      params: {
        stageId,
        label,
      },
    });
  }

  // Load route from Google Routes API
  useEffect(() => {
    let isMounted = true;

    async function loadRoute() {
      const routePoints = incomingPoints;

      if (routePoints.length < 2) {
        return;
      }

      try {
        const start = routePoints[0];
        const end = routePoints[routePoints.length - 1];

        const coords = await fetchRoutePolyline(
          {
            latitude: start.latitude,
            longitude: start.longitude,
          },
          {
            latitude: end.latitude,
            longitude: end.longitude,
          },
          routePoints.slice(1, -1).map((point) => ({
            latitude: point.latitude,
            longitude: point.longitude,
          })),
        );

        console.log(
          'Route coords loaded:',
          coords.length,
          'First:',
          coords[0],
          'Last:',
          coords[coords.length - 1]
        );

        if (isMounted) {
          setRouteCoords(coords);
        }
      } catch (err) {
        console.log('Failed to load route:', err);
      }
    }

    loadRoute();

    return () => {
      isMounted = false;
    };
  }, [incomingPoints]);

  // Add markers and route to the Google Navigation SDK MapView.
  useEffect(() => {
    if (
      !mapViewController ||
      !mapReady ||
      routeCoords.length < 2
    ) {
      return;
    }

    const controller = mapViewController;
    let cancelled = false;

    async function populateMap() {
      try {
        // Wait for the map to finish clearing
        await controller.clearMapView();

        if (cancelled) return;

        // Convert route coordinates to Navigation SDK format
        const polylinePoints = routeCoords.map((coordinate) => ({
          lat: coordinate.latitude,
          lng: coordinate.longitude,
        }));

        console.log('Polyline points:', polylinePoints.length);

        // Check for invalid coordinates
        const invalidPoints = polylinePoints.filter(
          (point) =>
            !Number.isFinite(point.lat) ||
            !Number.isFinite(point.lng) ||
            Math.abs(point.lat) > 90 ||
            Math.abs(point.lng) > 180
        );

        console.log('Invalid polyline points:', invalidPoints.length);

        if (invalidPoints.length > 0) {
          console.log('Invalid points:', invalidPoints);
          return;
        }

        // Add the route polyline
        const polyline = await controller.addPolyline({
          id: 'route',
          points: polylinePoints,
          color: '#0000ff',
          width: 8,
          visible: true,
          zIndex: 10,
        });

        //console.log('Polyline added:', polyline);

        if (cancelled) return;

        // Add adventure markers
        for (let index = 0; index < incomingPoints.length; index++) {
          if (cancelled) return;

          const point = incomingPoints[index];

          await controller.addMarker({
            id: `incoming-${index}`,
            position: {
              lat: point.latitude,
              lng: point.longitude,
            },
            title: point.name,
          });
        }

        console.log('Finished populating map');

        // Check which polylines are actually registered
        const polylines = await controller.getPolylines();

        //console.log('Polylines currently on map:', polylines);

      } catch (err) {
        console.error('Failed to populate map:', err);
      }
    }

    populateMap();

    return () => {
      cancelled = true;
    };

  }, [
    mapViewController,
    mapReady,
    incomingPoints,
    routeCoords,
  ]);



  return (
    <View className="flex-1">
      <MapView
        style={{ flex: 1 }}
        initialCameraPosition={{
          // Katoomba area
          target: {
            lat: -33.7125,
            lng: 150.3119,
          },
          zoom: 12,
        }}
        onMapViewControllerCreated={(controller) => {
          console.log('MapViewController created');
          setMapViewController(controller);
        }}
        onMapReady={() => {
          console.log('Map is ready');
          setMapReady(true);
        }}
      />

      {/* Floating back button */}
      <TouchableOpacity
        onPress={handleBackToAdventure}
        style={{
          position: 'absolute',
          top: insets.top + 12,
          left: 16,
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: 'rgba(255,255,255,0.9)',
          justifyContent: 'center',
          alignItems: 'center',
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.15,
          shadowRadius: 4,
          elevation: 4,
        }}
      >
        <Ionicons
          name="arrow-back"
          size={22}
          color="#0B2E5C"
        />
      </TouchableOpacity>

      {/* Trip name pill next to the back button */}
      {tripName ? (
        <View
          style={{
            position: 'absolute',
            top: insets.top + 12,
            left: 64,
            right: 16,
            height: 40,
            borderRadius: 20,
            backgroundColor: 'rgba(255,255,255,0.9)',
            justifyContent: 'center',
            paddingHorizontal: 14,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.15,
            shadowRadius: 4,
            elevation: 4,
          }}
        >
          <Text
            className="font-gothic-bold text-[#0B2E5C] text-sm"
            numberOfLines={1}
          >
            {tripName}
          </Text>
        </View>
      ) : null}

      {incomingPoints.length > 0 ? ( /* Start Navigation button */
        <TouchableOpacity
          onPress={() =>
            router.navigate({
              pathname: '/navigationMap',
              params: {
                tripName: tripName ?? '',
                points: JSON.stringify(incomingPoints),
              },
            })
          }
          style={{
            position: 'absolute',
            bottom: insets.bottom + 20,
            left: 20,
            right: 20,
            height: 52,
            borderRadius: 26,
            backgroundColor: '#F4B400',
            justifyContent: 'center',
            alignItems: 'center',
            elevation: 5,
          }}
        >
          <Text className="font-gothic-bold text-[#222] text-base">
            Start navigation
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}