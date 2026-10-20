import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View, Text, TouchableOpacity, useWindowDimensions } from 'react-native';
import {
  MapView,
  type MapViewController,
  type Marker,
  NavigationSessionStatus,
  useNavigation,
} from '@googlemaps/react-native-navigation-sdk';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchRoutePolyline, type LatLng } from '@/services/adventureStages';
import { getTourHotels, type HotelMapItem } from '@/services/hotelApi';
import { withinHotelRadius, pointFromNavigationEvent,
  DEFAULT_HOTEL_RADIUS, HOTEL_RADII, type GpsPoint, type HotelRadius } from '@/services/hotelGeo';
import { request, PERMISSIONS, RESULTS } from 'react-native-permissions';


// Points coming from Adventure
type IncomingPoint = {
  name: string;
  latitude: number;
  longitude: number;
};

// I had to add this because the previous starting camera location/zoom level was hard-coded.
function calculateCameraPosition(
  points: IncomingPoint[],
  width: number,
  height: number,
  verticalPadding: number
) {
  const validPoints = points.filter(
    (p) =>
      Number.isFinite(p.latitude) &&
      Number.isFinite(p.longitude) &&
      Math.abs(p.latitude) <= 90 &&
      Math.abs(p.longitude) <= 180
  );

  if (validPoints.length === 0) return undefined;

  const latitudes = validPoints.map((p) => p.latitude);
  const longitudes = validPoints.map((p) => p.longitude);

  const minLat = Math.min(...latitudes);
  const maxLat = Math.max(...latitudes);
  const minLng = Math.min(...longitudes);
  const maxLng = Math.max(...longitudes);

  // Convert latitude to the Mercator map projection
  const mercatorY = (latitude: number) => {
    const clamped = Math.max(
      -85.05112878,
      Math.min(85.05112878, latitude)
    );
    const radians = (clamped * Math.PI) / 180;

    return (
      1 -
      Math.log(Math.tan(radians) + 1 / Math.cos(radians)) /
        Math.PI
    ) / 2;
  };

  const northY = mercatorY(maxLat);
  const southY = mercatorY(minLat);


  const centerLng = (minLng + maxLng) / 2;

  // Calculate the zoom needed to fit the markers
  const lngSpan = (maxLng - minLng) / 360;
  const latSpan = southY - northY;

  const availableWidth = Math.max(1, width - 80);
  const availableHeight = Math.max(
    1,
    height - verticalPadding * 2
  );

  const zoomLng =
    lngSpan > 0
      ? Math.log2(availableWidth / (256 * lngSpan))
      : 18;

  const zoomLat =
    latSpan > 0
      ? Math.log2(availableHeight / (256 * latSpan))
      : 18;

  const zoom =
    validPoints.length === 1
      ? 14
      : Math.max(2, Math.min(18, zoomLng, zoomLat) - 0.25);


  // Move the markers down on the screen
  const verticalOffset = 100;

  const centerY =
    (northY + southY) / 2 -
    verticalOffset / (256 * Math.pow(2, zoom));

  const centerLat =
    (Math.atan(Math.sinh(Math.PI * (1 - 2 * centerY))) *
      180) /
    Math.PI;


  return {
    target: {
      lat: centerLat,
      lng: centerLng,
    },
    zoom,
  };
}



export default function Map() {
  const insets = useSafeAreaInsets();

  // Needed for calculating the camera position/zoom to show all markers at once
  const { width, height } = useWindowDimensions();

  const { tripName, points, stageId, label } = useLocalSearchParams<{
    tripName?: string;
    points?: string;
    stageId?: string;
    label?: string;
  }>();

  const [mapViewController, setMapViewController] =
    useState<MapViewController | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [routeDrawn, setRouteDrawn] = useState(true);
  const displayedHotelIds = useRef(new Set<string>());
  const hotelUpdateQueue = useRef<Promise<void>>(Promise.resolve());
  const [hotelRadius, setHotelRadius] = useState<HotelRadius>(DEFAULT_HOTEL_RADIUS);
  const [showHotels, setShowHotels] = useState(true);
  const [gpsMode, setGpsMode] = useState<'real' | 'simulated'>(
    process.env.EXPO_PUBLIC_NAVIGATION_SIMULATION === 'true' ? 'simulated' : 'real');
  const [gpsLocation, setGpsLocation] = useState<GpsPoint | null>(null);
  const [allTourHotels, setAllTourHotels] = useState<HotelMapItem[]>([]);
  const [hotelMessage, setHotelMessage] = useState('');
  const { navigationController, setOnLocationChanged } = useNavigation();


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


  const initialCameraPosition = useMemo(() => {
    const verticalPadding = Math.max(
      insets.top + 64,
      insets.bottom + 96
    );

    return calculateCameraPosition(
      incomingPoints,
      width,
      height,
      verticalPadding
    );
  }, [
    incomingPoints,
    width,
    height,
    insets.top,
    insets.bottom,
]);

  console.log('Incoming points from Adventure:', incomingPoints);
  // The preview and navigation screens use the same Google navigation GPS feed.
  // Raw physical device GPS is never substituted with a Katoomba constant.
  useFocusEffect(useCallback(() => {
    let alive = true;
    setGpsLocation(null);
    const onLocation = (event: unknown) => {
      const fix = pointFromNavigationEvent(event);
      if (alive && fix) setGpsLocation(fix);
    };
    setOnLocationChanged(onLocation);
    (async () => {
      const permission = await request(Platform.OS === 'android'
        ? PERMISSIONS.ANDROID.ACCESS_FINE_LOCATION
        : PERMISSIONS.IOS.LOCATION_WHEN_IN_USE);
      if (!alive || permission !== RESULTS.GRANTED) {
        if (alive) setHotelMessage('Location permission required to display nearby hotels.');
        return;
      }
      const accepted = await navigationController.areTermsAccepted();
      if (!accepted && !await navigationController.showTermsAndConditionsDialog()) return;
      const status = await navigationController.init();
      if (!alive || status !== NavigationSessionStatus.OK) return;
      await navigationController.startUpdatingLocation();
      if (alive && gpsMode === 'simulated' && incomingPoints.length) {
        const start = incomingPoints[0];
        navigationController.simulator.simulateLocation({ lat: start.latitude, lng: start.longitude });
      } else if (alive && gpsMode === 'real') {
        navigationController.simulator.stopLocationSimulation();
      }
    })().catch((error) => {
      console.warn('Map location initialization failed', error);
      if (alive) setHotelMessage('Unable to obtain GPS location.');
    });
    return () => { alive = false; setOnLocationChanged(null); };
  }, [navigationController, setOnLocationChanged, gpsMode, incomingPoints]));

  useEffect(() => {
    let active = true;
    if (!incomingPoints.length || !showHotels) {
      setAllTourHotels([]);
      return;
    }
    setHotelMessage('Loading hotels for this tour…');
    getTourHotels(incomingPoints)
      .then((data) => {
        if (!active) return;
        setAllTourHotels(data.hotels);
        setHotelMessage(data.warning || (data.hotels.length
          ? `${data.hotels.length} hotels along this tour` :
            'No imported Hotelbeds hotels found along this tour.'));
      })
      .catch((error) => { if (active) { setAllTourHotels([]); setHotelMessage(String(error)); } });
    return () => { active = false; };
  }, [incomingPoints, showHotels]);

  const visibleHotels = useMemo(() =>
    withinHotelRadius(allTourHotels, gpsLocation, hotelRadius, showHotels),
    [allTourHotels, gpsLocation, hotelRadius, showHotels]);

  // Native marker updates are serialised to avoid stale pins during rapid GPS updates.
  // Route clearing waits for this queue before rebuilding the POI markers.
  useEffect(() => {
    if (!mapViewController || !mapReady || !routeDrawn) return;
    const controller = mapViewController;
    let cancelled = false;
    hotelUpdateQueue.current = hotelUpdateQueue.current.catch(() => {}).then(async () => {
      if (cancelled) return;
      const desired = new Set(visibleHotels.map((hotel) => `hotel-${hotel.code}`));
      for (const old of displayedHotelIds.current) {
        if (!desired.has(old)) {
          await controller.removeMarker(old);
          displayedHotelIds.current.delete(old);
        }
      }
      for (const hotel of visibleHotels) {
        if (cancelled) return;
        const id = `hotel-${hotel.code}`;
        if (displayedHotelIds.current.has(id)) continue;

        // I had to add these 3 to fix "Could not update hotel markers: [TypeError: undefined is not a function]"
        const numericPrice =
          hotel.price == null || String(hotel.price).trim() === ""
            ? null
            : Number(hotel.price);
        const validPrice =
          numericPrice !== null && Number.isFinite(numericPrice)
            ? numericPrice
            : null;
        const price = validPrice === null
          ? 'Rate unavailable'
          : `${hotel.currency || 'AUD'} ${validPrice.toFixed(0)}`;

        try {
          await controller.addMarker({
            id, position: { lat: hotel.latitude, lng: hotel.longitude },
            title: hotel.name, snippet: `${price} · tap to view`,
            ...(Platform.OS === 'android'
              ? {
                  imgPath: `godrivin-hotel-price://${
                    validPrice === null
                      ? 'NA'
                      : `${hotel.currency || 'AUD'}:${Math.round(
                          Math.max(0, Math.min(99999, validPrice))
                        )}`
                  }`,
                }
              : {}),
            anchor: { u: 0.5, v: 1 },
          });
        } catch (error) {
          console.warn(`House + price hotel marker unavailable for ${hotel.code}; using default`, error);
          await controller.addMarker({ id,
            position: { lat: hotel.latitude, lng: hotel.longitude },
            title: hotel.name, snippet: price });
        }
        displayedHotelIds.current.add(id);
      }
    }).catch((error) => console.warn('Could not update hotel markers:', error));
    return () => { cancelled = true; };
  }, [mapViewController, mapReady, routeDrawn, visibleHotels]);

  const openHotel = useCallback((marker: Marker) => {
    const hotel = visibleHotels.find((item) => `hotel-${item.code}` === marker.id);
    if (!hotel) return;
    router.push({ pathname: '/hotelDetail', params: {
      hotelCode: hotel.code, hotelName: hotel.name,
      markerPrice: hotel.price == null ? '' : String(hotel.price),
      markerCurrency: hotel.currency ?? '', rateKey: hotel.rateKey ?? '',
      roomName: hotel.roomName ?? '', checkIn: hotel.checkIn ?? '',
      checkOut: hotel.checkOut ?? '',
    } });
  }, [visibleHotels]);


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
        setRouteDrawn(false);
        await hotelUpdateQueue.current.catch(() => {});
        displayedHotelIds.current.clear();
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
        if (!cancelled) setRouteDrawn(true);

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
        initialCameraPosition={initialCameraPosition}

        onMapViewControllerCreated={(controller) => {
          console.log('MapViewController created');
          setMapViewController(controller);
        }}
        onMarkerClick={openHotel}
        onMarkerInfoWindowTapped={openHotel}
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

      <View style={{ position: 'absolute', top: insets.top + 62, left: 12, right: 12,
        backgroundColor: 'rgba(255,255,255,0.96)', borderRadius: 14, padding: 10,
        elevation: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontWeight: '700', color: '#0B2E5C' }}>Hotels near my GPS</Text>
          <TouchableOpacity onPress={() => setShowHotels(!showHotels)}
            accessibilityRole="switch" accessibilityState={{ checked: showHotels }}
            style={{ padding: 7, borderRadius: 8, backgroundColor: showHotels ? '#FFBD00' : '#e2e8f0' }}>
            <Text style={{ fontWeight: '700' }}>{showHotels ? 'ON' : 'OFF'}</Text>
          </TouchableOpacity>
        </View>
        {showHotels && <View style={{ flexDirection: 'row', marginTop: 7, justifyContent: 'space-between' }}>
          {HOTEL_RADII.map((km) => <TouchableOpacity key={km} onPress={() => setHotelRadius(km)}
            style={{ backgroundColor: hotelRadius === km ? '#FFBD00' : '#edf2f7',
              borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 }}>
            <Text style={{ color: '#0B2E5C', fontWeight: '600' }}>{km} km</Text>
          </TouchableOpacity>)}
        </View>}
        <Text style={{ marginTop: 5, color: '#64748b', fontSize: 11 }}>
          {gpsLocation ? `${visibleHotels.length} nearby · ${gpsMode === 'simulated' ? 'Simulated' : 'Live'} GPS` :
            'Waiting for a valid GPS position…'}
          {showHotels && hotelMessage ? ` · ${hotelMessage}` : ''}
        </Text>
        <TouchableOpacity onPress={() => setGpsMode(gpsMode === 'simulated' ? 'real' : 'simulated')}
          style={{ alignSelf: 'flex-start', paddingVertical: 5, paddingHorizontal: 8,
            backgroundColor: '#e2e8f0', borderRadius: 7, marginTop: 5 }}>
          <Text style={{ color: '#0B2E5C', fontSize: 11 }}>GPS mode: {gpsMode} · tap to switch</Text>
        </TouchableOpacity>
      </View>

      {incomingPoints.length > 0 ? ( /* Start Navigation button */
        <TouchableOpacity
          onPress={() =>
            router.navigate({
              pathname: '/navigationMap',
              params: {
                tripName: tripName ?? '',
                points: JSON.stringify(incomingPoints),
                hotelRadius: String(hotelRadius),
                showHotels: String(showHotels),
                initialGpsMode: gpsMode,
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