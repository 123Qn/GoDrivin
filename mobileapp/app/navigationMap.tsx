import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {useFocusEffect,useLocalSearchParams,useRouter,} from 'expo-router';
import { request, PERMISSIONS, RESULTS } from 'react-native-permissions';
import { Snackbar } from 'react-native-snackbar';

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

import { getNearbyHotels, type HotelMapItem } from '@/services/hotelApi';

type TripPoint = {
  name: string;
  latitude: number;
  longitude: number;
};

const simulationEnabled = process.env.EXPO_PUBLIC_NAVIGATION_SIMULATION === 'true';

function markerId(code: string) {
  return `hotel-${code}`;
}

const HOTEL_PRICE_MARKER_PREFIX = 'godrivin_hotel_price';
const MAX_MARKER_PRICE = 99999;

/**
 * The Navigation SDK accepts local image assets but not arbitrary React views.
 * To keep the visible pin fully dynamic without modifying the native SDK, a price
 * pin is assembled from several transparent marker layers at the same coordinate:
 * one coloured base + a dollar-sign layer + one layer per digit.
 *
 * Example for $206:
 *   base.png + dollar-3.png + digit-3-0-2.png + digit-3-1-0.png + digit-3-2-6.png
 */
function priceMarkerLayerPaths(price: number | null): string[] {
  if (Platform.OS !== 'android') return [];

  const base = `${HOTEL_PRICE_MARKER_PREFIX}_base.png`;
  if (price == null || !Number.isFinite(price)) {
    return [base, `${HOTEL_PRICE_MARKER_PREFIX}_na.png`];
  }

  const roundedPrice = Math.max(0, Math.min(MAX_MARKER_PRICE, Math.round(price)));
  const digits = String(roundedPrice);
  const length = digits.length;

  return [
    base,
    `${HOTEL_PRICE_MARKER_PREFIX}_dollar_${length}.png`,
    ...digits.split('').map(
      (digit, index) => `${HOTEL_PRICE_MARKER_PREFIX}_digit_${length}_${index}_${digit}.png`,
    ),
  ];
}

function priceMarkerLayerId(code: string, index: number) {
  return `${markerId(code)}::price-layer-${index}`;
}

export default function NavigationMap() {
  const router = useRouter();
  const { points, tripName } = useLocalSearchParams<{
    points?: string;
    tripName?: string;
  }>();

  const [navigationViewController, setNavigationViewController] =
    useState<NavigationViewController | null>(null);
  const [mapViewController, setMapViewController] = useState<MapViewController | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [hasLocation, setHasLocation] = useState(false);
  const [isNavigationInitialized, setIsNavigationInitialized] = useState(false);
  const [hotels, setHotels] = useState<HotelMapItem[]>([]);
  const [simulationStarted, setSimulationStarted] = useState(false);
  const [simulationPaused, setSimulationPaused] = useState(false);

  const hasStartedNavigation = useRef(false);
  const currentWaypointIndex = useRef(0);
  const pausedForHotel = useRef(false);
  const mounted = useRef(true);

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

  const hotelByMarkerId = useMemo(() => {
    const byMarker = new Map<string, HotelMapItem>();

    hotels.forEach((hotel) => {
      // Fallback/default marker id (used on iOS or if custom layers are unavailable).
      byMarker.set(markerId(hotel.code), hotel);

      priceMarkerLayerPaths(hotel.price).forEach((_, index) => {
        byMarker.set(priceMarkerLayerId(hotel.code, index), hotel);
      });
    });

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
      Snackbar.show({ text: 'No valid trip stops were selected.', duration: Snackbar.LENGTH_SHORT });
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

      if (simulationEnabled && selectedPoints.length > 0) {
        navigationController.simulator.simulateLocation({
          lat: -33.7031,
          lng: 150.2907,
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
      if (next.routeStatus !== RouteStatus.OK) {
        console.error('Could not continue multi-stop route:', next.routeStatus);
        return;
      }

      await navigationController.startGuidance();
      if (simulationEnabled && simulationStarted) {
        navigationController.simulator.simulateLocationsAlongExistingRoute({ speedMultiplier: 5 });
      }
    });
    setOnRouteChanged(() => console.log('Route changed'));
    setOnNavigationReady(() => console.log('Navigation ready'));
    setOnLocationChanged(() => {
      if (mounted.current) setHasLocation(true);
    });
    setOnRawLocationChanged((event) => console.log('Raw location:', event));

    return () => removeAllListeners();
  }, [
    navigationController,
    removeAllListeners,
    setOnArrival,
    setOnLocationChanged,
    setOnNavigationReady,
    setOnRawLocationChanged,
    setOnRouteChanged,
    simulationStarted,
  ]);

  useEffect(() => {
    if (isNavigationInitialized && hasLocation && !hasStartedNavigation.current) {
      hasStartedNavigation.current = true;
      startNavigation();
    }
  }, [hasLocation, isNavigationInitialized, startNavigation]);

  // Load nearby hotel rows and their current stored prices from the database.
  useEffect(() => {
    if (!selectedPoints.length) return;
    let active = true;

    const centre = selectedPoints.reduce(
      (sum, point) => ({
        latitude: sum.latitude + point.latitude / selectedPoints.length,
        longitude: sum.longitude + point.longitude / selectedPoints.length,
      }),
      { latitude: 0, longitude: 0 },
    );

    getNearbyHotels(centre.latitude, centre.longitude)
      .then((items) => {
        if (active && mounted.current) setHotels(items);
      })
      .catch((error) => console.error('Failed to load database hotels:', error));

    return () => {
      active = false;
    };
  }, [selectedPoints]);

  // Hotels are part of the navigation experience, so draw them automatically once
  // both the native map and database result are ready.
  useEffect(() => {
    if (!mapReady || !mapViewController || !hotels.length) return;
    let cancelled = false;

    async function drawHotels() {
      for (const hotel of hotels) {
        if (cancelled) return;

        const priceText =
          hotel.price == null
            ? 'Price unavailable'
            : `${hotel.currency ?? 'AUD'} $${hotel.price.toFixed(0)}`;
        const layerPaths = priceMarkerLayerPaths(hotel.price);

        // iOS fallback: keep a normal Google marker until the equivalent iOS
        // layered assets are added. Android is the current capstone target.
        if (!layerPaths.length) {
          await mapViewController.addMarker({
            id: markerId(hotel.code),
            position: { lat: hotel.latitude, lng: hotel.longitude },
            title: hotel.name,
            snippet: `${priceText} · tap to view`,
          });
          continue;
        }

        // Google Navigation SDK on Android resolves imgPath with
        // BitmapDescriptorFactory.fromAsset(). Keep these files in the ROOT
        // android/app/src/main/assets directory and pass only the file name.
        //
        // Each transparent image has the same dimensions/anchor. Stacking them at
        // the same lat/lng visually creates one HOTEL + price marker.
        try {
          for (let index = 0; index < layerPaths.length; index += 1) {
            await mapViewController.addMarker({
              id: priceMarkerLayerId(hotel.code, index),
              position: { lat: hotel.latitude, lng: hotel.longitude },
              imgPath: layerPaths[index],
              anchor: { u: 0.5, v: 1.0 },
              title: hotel.name,
              snippet: `${priceText} · tap to view`,
            });
          }
        } catch (error) {
          console.error(
            `Custom price marker failed for ${hotel.name}; using default marker instead.`,
            error,
          );

          // Remove any layers that were added before the decode failed.
          layerPaths.forEach((_, index) =>
            mapViewController.removeMarker(priceMarkerLayerId(hotel.code, index)),
          );

          await mapViewController.addMarker({
            id: markerId(hotel.code),
            position: { lat: hotel.latitude, lng: hotel.longitude },
            title: hotel.name,
            snippet: `${priceText} · tap to view`,
          });
        }
      }
    }

    drawHotels().catch((error) => console.error('Could not draw hotel price markers:', error));
    return () => {
      cancelled = true;
      hotels.forEach((hotel) => {
        const layerPaths = priceMarkerLayerPaths(hotel.price);
        if (!layerPaths.length) {
          mapViewController.removeMarker(markerId(hotel.code));
          return;
        }
        layerPaths.forEach((_, index) =>
          mapViewController.removeMarker(priceMarkerLayerId(hotel.code, index)),
        );
      });
    };
  }, [hotels, mapReady, mapViewController]);

  const openHotel = useCallback(
    async (marker: Marker) => {
      const hotel = hotelByMarkerId.get(marker.id);
      if (!hotel) return;

      pausedForHotel.current = true;
      try {
        await navigationController.stopGuidance();
        if (simulationEnabled && simulationStarted && !simulationPaused) {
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
        },
      });
    },
    [hotelByMarkerId, navigationController, router, simulationPaused, simulationStarted],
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
      if (simulationEnabled && simulationStarted) {
        navigationController.simulator.resumeLocationSimulation();
        setSimulationPaused(false);
      }
    }, [navigationController, simulationStarted]),
  );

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
    navigationController.simulator.simulateLocation({ lat: -33.7031, lng: 150.2907 });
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
        {hotels.length ? `${hotels.length} bookable hotels shown on route` : 'Loading hotels…'}
      </Text>

      <View style={{ flexDirection: 'row', justifyContent: 'space-around', padding: 10 }}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={{ padding: 11, backgroundColor: '#FFBD00', borderRadius: 8 }}
        >
          <Text style={{ color: '#12365D', fontWeight: 'bold' }}>Back</Text>
        </TouchableOpacity>

        {!simulationStarted ? (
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

        <TouchableOpacity
          onPress={resetSimulationLocation}
          style={{ padding: 11, backgroundColor: '#ff6b6b', borderRadius: 8 }}
        >
          <Text style={{ color: '#12365D', fontWeight: 'bold' }}>Reset</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
