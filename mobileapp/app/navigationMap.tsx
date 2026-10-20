import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {useFocusEffect,useLocalSearchParams,useRouter,} from 'expo-router';
import { request, PERMISSIONS, RESULTS } from 'react-native-permissions';
import { Snackbar } from 'react-native-snackbar';
import { getTourHotels, type HotelMapItem } from '@/services/hotelApi';
import { pointFromNavigationEvent, withinHotelRadius, HOTEL_RADII,
  DEFAULT_HOTEL_RADIUS, type GpsPoint, type HotelRadius } from '@/services/hotelGeo';

import {
  CameraPerspective,
  DisplayOptions,
  MapViewController,
  NavigationSessionStatus,
  NavigationView,
  NavigationViewController,
  RouteStatus,
  TravelMode,
  type Marker,
  useNavigation,
} from '@googlemaps/react-native-navigation-sdk';



type TripPoint = {
  name: string;
  latitude: number;
  longitude: number;
};


type GpsMode = 'simulated' | 'real';
const DEFAULT_GPS_MODE: GpsMode =
  process.env.EXPO_PUBLIC_NAVIGATION_SIMULATION === 'true'
    ? 'simulated'
    : 'real';

function markerId(code: string) {
  return `hotel-${code}`;
}

// Simulation starts at the currently selected tour, not a fixed Katoomba coordinate.

const MAX_MARKER_PRICE = 99999;

// The starting location for the simulated GPS
let start_lat: number;
let start_long: number;

let destination_code: string; // e.g. "SYD" for sydney region
let zone_code: number;        // e.g. 34 for Katoomba

/**
 * Native Android draws a GoDrivin yellow pin with a NAVY HOUSE icon and
 * the genuine Hotelbeds price (or N/A when no rate has been confirmed).
 * Both the overview and turn-by-turn screen pass this same image identifier.
 * No extra Hotelbeds request is made merely to render the marker.
 */
function hotelPriceMarkerImage(
  price: number | null,
  currency: string = 'AUD'
): string | undefined {
  if (Platform.OS !== 'android') return undefined;

  if (price === null || !Number.isFinite(price)) {
    return 'godrivin-hotel-price://NA';
  }

  const roundedPrice = Math.max(
    0,
    Math.min(MAX_MARKER_PRICE, Math.round(price))
  );

  return `godrivin-hotel-price://${currency}:${roundedPrice}`;
}



export default function NavigationMap() {
  const router = useRouter();
  const { points, tripName, hotelRadius: radiusParam, showHotels: showParam, initialGpsMode } =
    useLocalSearchParams<{ points?: string; tripName?: string; hotelRadius?: string;
      showHotels?: string; initialGpsMode?: GpsMode }>();
  const hotelRadius: HotelRadius = HOTEL_RADII.includes(Number(radiusParam) as HotelRadius)
    ? Number(radiusParam) as HotelRadius : DEFAULT_HOTEL_RADIUS;
  const showHotels = showParam !== 'false';


  const [navigationViewController, setNavigationViewController] =
    useState<NavigationViewController | null>(null);
  const [mapViewController, setMapViewController] = useState<MapViewController | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [hasLocation, setHasLocation] = useState(false);
  const [isNavigationInitialized, setIsNavigationInitialized] = useState(false);
  const [allTourHotels, setAllTourHotels] = useState<HotelMapItem[]>([]);
  const [gpsLocation, setGpsLocation] = useState<GpsPoint | null>(null);
  const [hotelMessage, setHotelMessage] = useState('');
  const [simulationStarted, setSimulationStarted] = useState(false);
  const [simulationPaused, setSimulationPaused] = useState(false);
  const [gpsMode, setGpsMode] = useState<GpsMode>(initialGpsMode || DEFAULT_GPS_MODE);

  const gpsModeRef = useRef<GpsMode>(initialGpsMode || DEFAULT_GPS_MODE);
  const hasStartedNavigation = useRef(false);
  const currentWaypointIndex = useRef(0);
  const pausedForHotel = useRef(false);
  const mounted = useRef(true);
  const drawnHotelIds = useRef(new Set<string>());
  const hotelMarkerQueue = useRef<Promise<void>>(Promise.resolve());

  const {
    navigationController,
    removeAllListeners,
    setOnArrival,
    setOnRouteChanged,
    setOnNavigationReady,
    setOnLocationChanged,
    setOnRawLocationChanged,
  } = useNavigation();

  const selectedPoints = useMemo<TripPoint[]>(() => {
    if (!points) return [];
    try {
      const parsed = JSON.parse(points);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((point) => ({
          name: String(point.name ?? ''),
          latitude: Number(point.latitude),
          longitude: Number(point.longitude),
        }))
        .filter(
          (point) =>
            point.name.length > 0 &&
            Number.isFinite(point.latitude) &&
            Number.isFinite(point.longitude) &&
            point.latitude >= -90 &&
            point.latitude <= 90 &&
            point.longitude >= -180 &&
            point.longitude <= 180,
        );
    } catch (error) {
      console.error('Could not parse selected trip points:', error);
      return [];
    }
  }, [points]);

  const hotels = useMemo(() =>
    withinHotelRadius(allTourHotels, gpsLocation, hotelRadius, showHotels),
    [allTourHotels, gpsLocation, hotelRadius, showHotels]);

  const hotelByMarkerId = useMemo(() => {
    const byMarker = new Map<string, HotelMapItem>();
    hotels.forEach((hotel) => byMarker.set(markerId(hotel.code), hotel));
    return byMarker;
  }, [hotels]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;

    };
  }, []);

  const requestPermissions = useCallback(async () => {
    const permission =
      Platform.OS === 'android'
        ? PERMISSIONS.ANDROID.ACCESS_FINE_LOCATION
        : PERMISSIONS.IOS.LOCATION_WHEN_IN_USE;
    const result = await request(permission);
    if (result === RESULTS.GRANTED) return true;

    Snackbar.show({
      text: 'Location permissions are required to use navigation.',
      duration: Snackbar.LENGTH_SHORT,
    });
    return false;
  }, []);

  const initializeNavigation = useCallback(async () => {
    const alreadyAccepted = await navigationController.areTermsAccepted();
    if (!alreadyAccepted) {
      const accepted = await navigationController.showTermsAndConditionsDialog();
      if (!accepted) return false;
    }

    const status = await navigationController.init();
    if (status === NavigationSessionStatus.OK) return true;

    console.error('Navigation initialization failed:', status);
    return false;
  }, [navigationController]);

  const routingOptions = useMemo(
    () => ({
      travelMode: TravelMode.DRIVING,
      avoidFerries: false,
      avoidTolls: false,
    }),
    [],
  );

  const displayOptions: DisplayOptions = useMemo(
    () => ({ showDestinationMarkers: true }),
    [],
  );

  const startNavigation = useCallback(async () => {
    if (!selectedPoints.length) {
      //Snackbar.show({ text: 'No valid trip stops were selected.', duration: Snackbar.LENGTH_SHORT });
      return;
    }

    const waypoints = selectedPoints.map((point) => ({
      title: point.name,
      // These POIs are actual stops. Using false makes them pass-through waypoints,
      // which is less reliable for arrival handling and multi-stop trips.
      vehicleStopover: true,
      position: { lat: point.latitude, lng: point.longitude },
    }));

    try {
      currentWaypointIndex.current = 0;
      const routeStatus = await navigationController.setDestinations(waypoints, {
        routingOptions,
        displayOptions,
      });

      console.log('Multi-stop route status:', routeStatus, waypoints);
      if (routeStatus !== RouteStatus.OK) {
        hasStartedNavigation.current = false;
        Snackbar.show({
          text: `Could not calculate this route (${String(routeStatus)}).`,
          duration: Snackbar.LENGTH_LONG,
        });
        return;
      }

      await navigationController.startGuidance();
      if (navigationViewController) {
        await navigationViewController.setNavigationUIEnabled(true);
        await navigationViewController.setFollowingPerspective(CameraPerspective.TILTED);
      }
    } catch (error) {
      hasStartedNavigation.current = false;
      console.error('Error starting multi-stop navigation:', error);
    }
  }, [
    displayOptions,
    navigationController,
    navigationViewController,
    routingOptions,
    selectedPoints,
  ]);

  // SDK lifecycle: permission -> init -> location updates -> first valid location -> route.
  useEffect(() => {
    let active = true;

    async function setupNavigation() {
      const hasPermission = await requestPermissions();
      if (!active || !hasPermission) return;

      const initialized = await initializeNavigation();
      if (!active || !initialized) return;

      await navigationController.startUpdatingLocation();
      if (!active) return;

      if (gpsModeRef.current === 'simulated' && selectedPoints.length > 0) {
        navigationController.simulator.simulateLocation({
          lat: selectedPoints[0].latitude,
          lng: selectedPoints[0].longitude,
        });
      }

      if (mounted.current) setIsNavigationInitialized(true);
    }

    setupNavigation().catch((error) => console.error('Navigation setup failed:', error));
    return () => {
      active = false;
    };
  }, [initializeNavigation, navigationController, requestPermissions, selectedPoints.length]);

  useEffect(() => {
    setOnArrival(async (event) => {
      console.log('Arrival event:', event);
      if (event.isFinalDestination) {
        await navigationController.stopGuidance();
        return;
      }

      currentWaypointIndex.current += 1;
      const next = await navigationController.continueToNextDestination();
      console.log('Continue to next destination:', next);
      if (!next?.waypoint || (next.routeStatus && next.routeStatus !== RouteStatus.OK)) {
        console.error('Could not continue multi-stop route:', next.routeStatus);
        return;
      }

      await navigationController.startGuidance();
      if (gpsMode === 'simulated' && simulationStarted) {
        navigationController.simulator.simulateLocationsAlongExistingRoute({ speedMultiplier: 5 });
      }
    });
    setOnRouteChanged(() => console.log('Route changed'));
    setOnNavigationReady(() => console.log('Navigation ready'));
    setOnLocationChanged((event) => {
      const point = pointFromNavigationEvent(event);
      if (mounted.current && point) {
        setHasLocation(true);
        // Location updates move the nearby-hotel bubble in real and simulator modes.
        setGpsLocation((previous) => previous &&
          Math.abs(previous.latitude - point.latitude) < 0.00001 &&
          Math.abs(previous.longitude - point.longitude) < 0.00001 ? previous : point);
      }
    });
    //setOnRawLocationChanged((event) => console.log('Raw location:', event));

    return () => removeAllListeners();
  }, [
    navigationController,
    removeAllListeners,
    setOnArrival,
    setOnLocationChanged,
    setOnNavigationReady,
    setOnRawLocationChanged,
    setOnRouteChanged,
    gpsMode,
    simulationStarted,
  ]);

  useEffect(() => {
    if (isNavigationInitialized && hasLocation && !hasStartedNavigation.current) {
      hasStartedNavigation.current = true;
      startNavigation();
    }
  }, [hasLocation, isNavigationInitialized, startNavigation]);


  // Select the Hotelbeds catalogue pool ONCE per curated tour. Movement and
  // 1/5/10/25 km range switches operate on this pool locally, without API calls.
  useEffect(() => {
    let active = true;
    if (!selectedPoints.length || !showHotels) { setAllTourHotels([]); return; }
    setHotelMessage('Loading hotels for this tour…');
    getTourHotels(selectedPoints)
      .then((data) => {
        if (!active || !mounted.current) return;
        setAllTourHotels(data.hotels);
        setHotelMessage(data.warning || (data.hotels.length ? '' :
          'No Hotelbeds hotels imported within 25 km of this tour.'));
      })
      .catch((error) => {
        if (active) { setAllTourHotels([]); setHotelMessage(String(error)); }
      });
    return () => { active = false; };
  }, [selectedPoints, showHotels]);

  // Serialise native marker operations so a fast-changing GPS fix cannot leave
  // outdated pins behind. Never clear the navigation route or POI markers.
  useEffect(() => {
    if (!mapReady || !mapViewController) return;
    const controller = mapViewController;
    let cancelled = false;
    hotelMarkerQueue.current = hotelMarkerQueue.current.catch(() => {}).then(async () => {
      if (cancelled) return;
      const desired = new Set(hotels.map((hotel) => markerId(hotel.code)));
      for (const old of drawnHotelIds.current) {
        if (!desired.has(old)) {
          await controller.removeMarker(old);
          drawnHotelIds.current.delete(old);
        }
      }
      for (const hotel of hotels) {
        if (cancelled) return;
        const id = markerId(hotel.code);
        if (drawnHotelIds.current.has(id)) continue;
        const numericPrice =
          hotel.price == null || String(hotel.price).trim() === ""
            ? null
            : Number(hotel.price);

        const validPrice =
          numericPrice !== null && Number.isFinite(numericPrice)
            ? numericPrice
            : null;

        const priceText = validPrice === null
          ? 'Rate not confirmed'
          : `$${validPrice.toFixed(0)}`;

        const imagePath = hotelPriceMarkerImage(validPrice, hotel.currency || 'AUD');
        try {
          await controller.addMarker({
            id, position: { lat: hotel.latitude, lng: hotel.longitude },
            ...(imagePath ? { imgPath: imagePath } : {}),
            anchor: { u: 0.5, v: 1.0 }, title: hotel.name,
            snippet: `${priceText} · tap to view`,
          });
        } catch (error) {
          console.warn(`House + price hotel marker unavailable for ${hotel.code}; using default`, error);
          await controller.addMarker({ id,
            position: { lat: hotel.latitude, lng: hotel.longitude },
            title: hotel.name, snippet: `${priceText} · tap to view`,
          });
        }
        drawnHotelIds.current.add(id);
      }
    }).catch((error) => console.error('Hotel marker update failed', error));
    return () => { cancelled = true; };
  }, [hotels, mapReady, mapViewController]);

  const openHotel = useCallback(
    async (marker: Marker) => {
      const hotel = hotelByMarkerId.get(marker.id);
      if (!hotel) return;

      pausedForHotel.current = true;
      try {
        await navigationController.stopGuidance();
        if (gpsMode === 'simulated' && simulationStarted && !simulationPaused) {
          navigationController.simulator.pauseLocationSimulation();
          setSimulationPaused(true);
        }
      } catch (error) {
        console.warn('Could not pause navigation before opening hotel:', error);
      }

      router.push({
        pathname: '/hotelDetail',
        params: {
          hotelCode: hotel.code,
          checkIn: hotel.checkIn ?? '',
          checkOut: hotel.checkOut ?? '',
          hotelName: hotel.name,
          hotelStars: hotel.categoryName, // caregoryName contains the stars as a string. E.g. "THREE"

          // Pass the price displayed on the clicked marker
          markerPrice: hotel.price == null ? '' : String(hotel.price),
          markerCurrency: hotel.currency ?? '',
          rateKey: hotel.rateKey ?? '',
          roomName: hotel.roomName?.trim() || 'Standard King (demo)',
        },
      });
    },
    [hotelByMarkerId, navigationController, router, gpsMode, simulationPaused, simulationStarted],
  );

  // Returning from hotel/product flow resumes the same route instead of building a
  // second navigation session.
  useFocusEffect(
    useCallback(() => {
      if (!pausedForHotel.current) return;
      pausedForHotel.current = false;

      navigationController.startGuidance().catch((error) =>
        console.error('Could not resume guidance:', error),
      );
      if (gpsMode === 'simulated' && simulationStarted) {
        navigationController.simulator.resumeLocationSimulation();
        setSimulationPaused(false);
      }
    }, [navigationController, gpsMode, simulationStarted]),
  );

  const toggleGpsMode = useCallback(() => {
    if (!isNavigationInitialized) return;

    const nextMode: GpsMode =
      gpsModeRef.current === 'simulated'
        ? 'real'
        : 'simulated';

    try {
      // Stop any current simulated location.
      navigationController.simulator.stopLocationSimulation();

      if (nextMode === 'simulated') {
        if (!selectedPoints.length) return;
        // Switch back to the selected tour's starting point.
        navigationController.simulator.simulateLocation({
          lat: selectedPoints[0].latitude,
          lng: selectedPoints[0].longitude,
        });
      }

      // Update the selected GPS mode.
      gpsModeRef.current = nextMode;
      setGpsMode(nextMode);
      setGpsLocation(null);
      setHasLocation(false);

      // Reset the movement simulation controls.
      setSimulationStarted(false);
      setSimulationPaused(false);

      console.log('GPS mode changed to:', nextMode);

    } catch (error) {
      console.error('Could not switch GPS mode:', error);
    }
  }, [isNavigationInitialized, navigationController, selectedPoints]);


  const startSimulation = () => {
    navigationController.simulator.simulateLocationsAlongExistingRoute({ speedMultiplier: 5 });
    setSimulationStarted(true);
    setSimulationPaused(false);
  };

  const pauseSimulation = () => {
    navigationController.simulator.pauseLocationSimulation();
    setSimulationPaused(true);
  };

  const resumeSimulation = () => {
    navigationController.simulator.resumeLocationSimulation();
    setSimulationPaused(false);
  };

  const resetSimulationLocation = () => {
    navigationController.simulator.stopLocationSimulation();
    if (selectedPoints.length) navigationController.simulator.simulateLocation({
      lat: selectedPoints[0].latitude, lng: selectedPoints[0].longitude });
    setSimulationStarted(false);
    setSimulationPaused(false);
  };

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <NavigationView
        style={{ flex: 1 }}
        androidStylingOptions={{
          primaryDayModeThemeColor: '#34eba8',
          headerDistanceValueTextColor: '#76b5c5',
          headerInstructionsFirstRowTextSize: '20f',
        }}
        iOSStylingOptions={{
          navigationHeaderPrimaryBackgroundColor: '#34eba8',
          navigationHeaderDistanceValueTextColor: '#76b5c5',
        }}
        onMapReady={() => setMapReady(true)}
        onMarkerClick={openHotel}
        onMarkerInfoWindowTapped={openHotel}
        onRecenterButtonClick={() => console.log('Recenter button clicked')}
        onNavigationViewControllerCreated={setNavigationViewController}
        onMapViewControllerCreated={setMapViewController}
      />

      <Text style={{ color: '#12365D', fontWeight: 'bold', textAlign: 'center', paddingTop: 6 }}>
        {tripName}
      </Text>
      <Text style={{ color: '#64748b', textAlign: 'center', fontSize: 12 }}>
        {showHotels ? `${hotels.length} hotels within ${hotelRadius} km of ${gpsMode === 'real' ? 'device GPS' : 'simulated GPS'}` : 'Hotels hidden'}
        {gpsLocation ? '' : ' · waiting for a GPS position'}
        {hotelMessage ? ` · ${hotelMessage}` : ''}
      </Text>

      <View style={{
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 8,
      }}>
        <Text style={{ color: '#12365D', marginRight: 12 }}>
          GPS: {gpsMode === 'simulated' ? 'Simulated' : 'Device'}
        </Text>

        <TouchableOpacity
          disabled={!isNavigationInitialized}
          onPress={toggleGpsMode}
          style={{
            padding: 11,
            backgroundColor: '#FFBD00',
            borderRadius: 8,
          }}
        >
          <Text style={{ color: '#12365D', fontWeight: 'bold' }}>
            Switch to {gpsMode === 'simulated'
              ? 'Real GPS'
              : 'Simulated GPS'}
          </Text>
        </TouchableOpacity>
      </View>


      <View style={{ flexDirection: 'row', justifyContent: 'space-around', padding: 10 }}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={{ padding: 11, backgroundColor: '#FFBD00', borderRadius: 8 }}
        >
          <Text style={{ color: '#12365D', fontWeight: 'bold' }}>Back</Text>
        </TouchableOpacity>

        {gpsMode === 'real' ? null : !simulationStarted ? (
          <TouchableOpacity
            onPress={startSimulation}
            style={{ padding: 11, backgroundColor: '#FFBD00', borderRadius: 8 }}
          >
            <Text style={{ color: '#12365D', fontWeight: 'bold' }}>Simulate</Text>
          </TouchableOpacity>
        ) : simulationPaused ? (
          <TouchableOpacity
            onPress={resumeSimulation}
            style={{ padding: 11, backgroundColor: '#FFBD00', borderRadius: 8 }}
          >
            <Text style={{ color: '#12365D', fontWeight: 'bold' }}>Resume</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={pauseSimulation}
            style={{ padding: 11, backgroundColor: '#FFBD00', borderRadius: 8 }}
          >
            <Text style={{ color: '#12365D', fontWeight: 'bold' }}>Pause</Text>
          </TouchableOpacity>
        )}

        {gpsMode === 'simulated' && <TouchableOpacity
          onPress={resetSimulationLocation}
          style={{ padding: 11, backgroundColor: '#ff6b6b', borderRadius: 8 }}
        >
          <Text style={{ color: '#12365D', fontWeight: 'bold' }}>Reset</Text>
        </TouchableOpacity>}
      </View>
    </SafeAreaView>
  );
}
