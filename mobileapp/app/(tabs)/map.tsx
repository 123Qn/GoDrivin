import { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchRoutePolyline, type LatLng } from '@/services/adventureStages';


// ---------------------------------------------------------------
// File Test Only
// ---------------------------------------------------------------

type FakeMarker = {
  name: string;
  productCode: string;
  latitude: number;
  longitude: number;
};

const FAKE_MARKERS: FakeMarker[] = [
  {
    name: 'Double Dive With Sharks',
    productCode: 'PWQF1Y',
    latitude: -33.8523,
    longitude: 151.2108,
  },
  {
    name: 'Test Tour 2',
    productCode: 'FAKE002',
    latitude: -33.8688,
    longitude: 151.2193,
  },
];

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

  // Parse the points param into a real coordinate array
  const incomingPoints: IncomingPoint[] = useMemo(() => {
    if (!points) return [];
    try {
      const parsed = JSON.parse(points);
      if (Array.isArray(parsed)) return parsed;
      return [];
    } catch (err) {
      console.log('Failed to parse points param:', err);
      return [];
    }
  }, [points]);

  console.log('Incoming points from Adventure:', incomingPoints);

  const [markers] = useState<FakeMarker[]>(FAKE_MARKERS);
  const [routeCoords, setRouteCoords] = useState<LatLng[]>([]);

  function handleMarkerPress(marker: FakeMarker) {
    router.push({
    pathname: '/booking',
    params: {
      productCode: marker.productCode,
      name: marker.name,
      // when you rewrite please add stage so booking can recieve and make the back button on booking work :)
      tripName: tripName ?? '',
      points: points ?? '',
      stageId: stageId ?? '',
      label: label ?? '',
      },
    });
  }

  // Back button to Adventure detail, with the original stageId/label
  function handleBackToAdventure() {
    router.navigate({
      pathname: '/adventureDetail',
      params: { stageId, label },
    });
  }

  useEffect(() => {
    let isMounted = true;

    async function loadRoute() {

      const routePoints = incomingPoints.length >= 2 ? incomingPoints : FAKE_MARKERS;
      if (routePoints.length < 2) return;

      try {
        const start = routePoints[0];
        const end = routePoints[routePoints.length - 1];

        const coords = await fetchRoutePolyline(
          { latitude: start.latitude, longitude: start.longitude },
          { latitude: end.latitude, longitude: end.longitude }
        );
        console.log('Route coords loaded:', coords.length, 'First:', coords[0], 'Last:', coords[coords.length - 1]);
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

  return (
    <View className="flex-1">
      <MapView
        style={{ flex: 1 }}
        initialRegion={{
          latitude: -33.8688,
          longitude: 151.2093,
          latitudeDelta: 0.3,
          longitudeDelta: 0.3,
        }}
      >
        {/* Fake markers: blue */}
        {markers.map((marker, index) => (
          <Marker
            key={`fake-${index}`}
            coordinate={{
              latitude: marker.latitude,
              longitude: marker.longitude,
            }}
            title={marker.name}
            pinColor="blue"
            onPress={() => handleMarkerPress(marker)}
          />
        ))}

        {/* Incoming points from Adventure: red */}
        {incomingPoints.map((point, index) => (
          <Marker
            key={`incoming-${index}`}
            coordinate={{
              latitude: point.latitude,
              longitude: point.longitude,
            }}
            title={point.name}
            pinColor="red"
          />
        ))}

        {routeCoords.length > 0 && (
          <Polyline
            coordinates={routeCoords}
            strokeColor="#eecb05"
            strokeWidth={4}
          />
        )}
      </MapView>

      {/* Floating back button, top-left, returns to Adventure with the same stageId/label */}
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
        <Ionicons name="arrow-back" size={22} color="#0B2E5C" />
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
          <Text className="font-gothic-bold text-[#0B2E5C] text-sm" numberOfLines={1}>
            {tripName}
          </Text>
        </View>
      ) : null}
    </View>
  );
}