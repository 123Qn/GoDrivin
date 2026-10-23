import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View, Text, TouchableOpacity } from 'react-native';
import {
  MapView,
  type MapViewController,
  NavigationSessionStatus,
  useNavigation,
} from '@googlemaps/react-native-navigation-sdk';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchRoutePolyline, type LatLng } from '@/services/adventureStages';
import { getTourHotels, type HotelMapItem } from '@/services/hotelApi';
import { getTourActivities, type DbActivity } from '@/services/activityApi';
import { getBookedHotelStates, type BookedHotelState } from '@/services/bookedHotels';
import { useAuth } from '@/context/AuthContext';
import { useHotelMarkers } from '@/hooks/useHotelMarkers';
import { hotelMarkerId } from '@/services/hotelMarkers';
import { MAP_THEME } from '@/constants/mapTheme';
import { parseTourStops, poiLabelImagePath, type TourStop } from '@/services/navigationRoute';
import { withinHotelRadius, pointFromNavigationEvent,
  DEFAULT_HOTEL_RADIUS, HOTEL_RADII, type GpsPoint, type HotelRadius } from '@/services/hotelGeo';
import { request, PERMISSIONS, RESULTS } from 'react-native-permissions';


// Points coming from Adventure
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
  const [poiMarkersReady, setPoiMarkersReady] = useState(false);
  const [hotelLayerReady, setHotelLayerReady] = useState(true);
  const [hotelRadius, setHotelRadius] = useState<HotelRadius>(DEFAULT_HOTEL_RADIUS);
  const [showHotels, setShowHotels] = useState(true);
  const [showActivities, setShowActivities] = useState(true);
  const [allTourActivities, setAllTourActivities] = useState<DbActivity[]>([]);
  const [bookedHotels, setBookedHotels] = useState<BookedHotelState>({});
  const { userInfo } = useAuth();
  const [gpsMode, setGpsMode] = useState<'real' | 'simulated'>(
    process.env.EXPO_PUBLIC_NAVIGATION_SIMULATION === 'true' ? 'simulated' : 'real');
  const [gpsLocation, setGpsLocation] = useState<GpsPoint | null>(null);
  const [allTourHotels, setAllTourHotels] = useState<HotelMapItem[]>([]);
  const [hotelMessage, setHotelMessage] = useState('');
  const { navigationController, setOnLocationChanged } = useNavigation();


  // Parse the points param into a real coordinate array
  const incomingPoints: TourStop[] = useMemo(() => parseTourStops(points), [points]);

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
    if (!incomingPoints.length) {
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
  }, [incomingPoints]);

  // Activities come exclusively from GoDrivin's seeded DB, not Rezdy.
  useEffect(() => {
    let active = true;
    if (!incomingPoints.length) { setAllTourActivities([]); return; }
    getTourActivities(incomingPoints)
      .then((items) => { if (active) setAllTourActivities(items); })
      .catch((error) => {
        if (active) setAllTourActivities([]);
        console.warn('Database activities unavailable', error);
      });
    return () => { active = false; };
  }, [incomingPoints]);

  // Refresh server-verified bookings whenever the map becomes visible after checkout.
  useFocusEffect(useCallback(() => {
    let active = true;
    getBookedHotelStates(userInfo?.email)
      .then((states) => { if (active) setBookedHotels(states); })
      .catch((error) => {
        console.warn('Booking status could not be verified', error);
        if (active) setBookedHotels({});
      });
    return () => { active = false; };
  }, [userInfo?.email]));

  const visibleActivities = useMemo(() =>
    withinHotelRadius(allTourActivities, gpsLocation, hotelRadius, showActivities),
    [allTourActivities, gpsLocation, hotelRadius, showActivities]);

  const visibleHotels = useMemo(() =>
    withinHotelRadius(allTourHotels, gpsLocation, hotelRadius, showHotels),
    [allTourHotels, gpsLocation, hotelRadius, showHotels]);

  const { waitForMarkerUpdates, resetAfterMapClear } = useHotelMarkers({
    controller: mapViewController,
    ready: mapReady && hotelLayerReady,
    hotels: visibleHotels,
    activities: visibleActivities,
    bookedHotels,
  });

  const openMapMarker = useCallback((marker: { id: string }) => {
    const activity = visibleActivities.find((item) => `activity-${item.id}` === marker.id);
    if (activity) {
      router.push({ pathname: '/activityDetail', params: {
        name: activity.name,
        description: activity.description,
        price: activity.price == null ? '' : String(activity.price),
        currency: activity.currency,
        address: [activity.address, activity.city].filter(Boolean).join(', '),
      } });
      return;
    }
    const hotel = visibleHotels.find((item) => hotelMarkerId(item.code) === marker.id);
    if (!hotel) return;
    router.push({ pathname: '/hotelDetail', params: {
      hotelCode: hotel.code, hotelName: hotel.name,
      markerPrice: hotel.price == null ? '' : String(hotel.price),
      markerCurrency: hotel.currency ?? '', rateKey: hotel.rateKey ?? '',
      roomName: hotel.roomName ?? '', checkIn: hotel.checkIn ?? '',
      checkOut: hotel.checkOut ?? '',
    } });
  }, [visibleHotels, visibleActivities]);

  const [routeCoords, setRouteCoords] = useState<LatLng[]>([]);
  const poiZoomUpdateActive = useRef(false);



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

        if (isMounted) {
          setRouteCoords(coords);
        }
      } catch (err) {
        console.warn('Route preview failed; the map can still display hotels and tour stops.', err);
      }
    }

    loadRoute();

    return () => {
      isMounted = false;
    };
  }, [incomingPoints]);

  // Add markers and route to the Google Navigation SDK MapView.
  useEffect(() => {
    if (!mapViewController || !mapReady) {
      return;
    }

    const controller = mapViewController;
    let cancelled = false;

    async function populateMap() {
      try {
        setPoiMarkersReady(false);
        // Clear only after any pending native marker update has finished.
        setHotelLayerReady(false);
        await waitForMarkerUpdates();
        if (cancelled) return;
        await controller.clearMapView();
        resetAfterMapClear();

        if (cancelled) return;

        // Convert route coordinates to Navigation SDK format
        const polylinePoints = routeCoords.map((coordinate) => ({
          lat: coordinate.latitude,
          lng: coordinate.longitude,
        }));


        // Check for invalid coordinates
        const invalidPoints = polylinePoints.filter(
          (point) =>
            !Number.isFinite(point.lat) ||
            !Number.isFinite(point.lng) ||
            Math.abs(point.lat) > 90 ||
            Math.abs(point.lng) > 180
        );


        if (invalidPoints.length > 0) {
          console.warn('Invalid preview polyline; still showing tour stops and hotels.');
        }

        // A missing/invalid polyline must not block POI or nearby-hotel pins.
        if (polylinePoints.length >= 2 && invalidPoints.length === 0) {
          await controller.addPolyline({
            id: 'route',
            points: polylinePoints,
            color: MAP_THEME.navy,
            width: 6,
            visible: true,
            zIndex: 10,
          });
        }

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
            imgPath: poiLabelImagePath(point.name, 12),
            anchor: { u: 0.5, v: 0.5 },
          });
        }

        if (!cancelled) setPoiMarkersReady(true);

      } catch (err) {
        console.error('Failed to populate map:', err);
      } finally {
        if (!cancelled) setHotelLayerReady(true);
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
    resetAfterMapClear,
    waitForMarkerUpdates,
  ]);

  useEffect(() => {
    if (!mapViewController || !mapReady || !poiMarkersReady || !incomingPoints.length) return;

    const controller = mapViewController;
    let active = true;
    let updating = false;
    let lastZoomLevel = 12;
    const updatePoiMarkerZoom = async () => {
      if (!active || updating || poiZoomUpdateActive.current) return;
      updating = true;
      poiZoomUpdateActive.current = true;
      try {
        const camera = await controller.getCameraPosition();
        const zoomLevel = Math.round(camera.zoom ?? lastZoomLevel);
        if (zoomLevel !== lastZoomLevel) {
          await Promise.all(incomingPoints.map((point, index) => controller.addMarker({
            id: `incoming-${index}`,
            position: { lat: point.latitude, lng: point.longitude },
            imgPath: poiLabelImagePath(point.name, zoomLevel),
            anchor: { u: 0.5, v: 0.5 },
          })));
          lastZoomLevel = zoomLevel;
        }
      } catch (error) {
        console.warn('Could not scale POI labels with map zoom:', error);
      } finally {
        updating = false;
        poiZoomUpdateActive.current = false;
      }
    };
    const timer = setInterval(updatePoiMarkerZoom, 500);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [mapViewController, mapReady, poiMarkersReady, incomingPoints]);



  return (
    <View className="flex-1">
      <MapView
        style={{ flex: 1 }}
        initialCameraPosition={{
          target: {
            lat: incomingPoints[0]?.latitude ?? -33.7125,
            lng: incomingPoints[0]?.longitude ?? 150.3119,
          },
          zoom: 12,
        }}
        onMapViewControllerCreated={setMapViewController}
        onMarkerClick={openMapMarker}
        onMarkerInfoWindowTapped={openMapMarker}
        onMapReady={() => setMapReady(true)}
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
        <View style={{ flexDirection: 'row', marginTop: 8, justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontWeight: '700', color: MAP_THEME.navy }}>Activities from GoDrivin DB</Text>
          <TouchableOpacity onPress={() => setShowActivities((current) => !current)}
            accessibilityRole="switch" accessibilityState={{ checked: showActivities }}
            style={{ padding: 7, borderRadius: 8, backgroundColor: showActivities ? MAP_THEME.yellow : '#e2e8f0' }}>
            <Text style={{ fontWeight: '700', color: MAP_THEME.navy }}>{showActivities ? 'ON' : 'OFF'}</Text>
          </TouchableOpacity>
        </View>
        <Text style={{ marginTop: 5, color: '#64748b', fontSize: 11 }}>
          {gpsLocation ? `${visibleHotels.length} nearby · ${gpsMode === 'simulated' ? 'Simulated' : 'Live'} GPS` :
            'Waiting for a valid GPS position…'}
          {showActivities ? ` · ${visibleActivities.length} activities` : ''}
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
                showActivities: String(showActivities),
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
            backgroundColor: MAP_THEME.yellow,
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