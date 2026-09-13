import { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { router } from 'expo-router';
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

export default function Map() {
  const [markers] = useState<FakeMarker[]>(FAKE_MARKERS);
  const [routeCoords, setRouteCoords] = useState<LatLng[]>([]);

  function handleMarkerPress(marker: FakeMarker) {
    router.push({
      pathname: '/booking',
      params: {
        productCode: marker.productCode,
        name: marker.name,
      },
    });
  }

  useEffect(() => {
    let isMounted = true;

    async function loadRoute() {
      try {
        const coords = await fetchRoutePolyline(
          { latitude: FAKE_MARKERS[0].latitude, longitude: FAKE_MARKERS[0].longitude },
          { latitude: FAKE_MARKERS[1].latitude, longitude: FAKE_MARKERS[1].longitude }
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
  }, []);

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
        {markers.map((marker, index) => (
          <Marker
            key={index}
            coordinate={{
              latitude: marker.latitude,
              longitude: marker.longitude,
            }}
            title={marker.name}
            pinColor="#00A7B8"
            onPress={() => handleMarkerPress(marker)}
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
    </View>
  );
}