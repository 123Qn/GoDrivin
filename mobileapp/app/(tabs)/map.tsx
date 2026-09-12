import { useState } from 'react';
import { View, Text } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { router } from 'expo-router';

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

  function handleMarkerPress(marker: FakeMarker) {
    router.push({
      pathname: '/booking',
      params: {
        productCode: marker.productCode,
        name: marker.name,
      },
    });
  }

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
      </MapView>

    </View>
  );
}