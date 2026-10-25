import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { request, PERMISSIONS, RESULTS } from 'react-native-permissions';
import { Snackbar } from 'react-native-snackbar';
import { getTourHotels, type HotelMapItem } from '@/services/hotelApi';
import { getTourActivities, type DbActivity } from '@/services/activityApi';
import { getBookedHotelStates, type BookedHotelState } from '@/services/bookedHotels';
import { useAuth } from '@/context/AuthContext';
import { useHotelMarkers } from '@/hooks/useHotelMarkers';
import { hotelMarkerId } from '@/services/hotelMarkers';
import { MAP_THEME } from '@/constants/mapTheme';
import { parseTourStops, makeTourWaypoints } from '@/services/navigationRoute';
import { advanceToNextTourStop } from '@/services/navigationAdvance';
import { releaseNavigationSession } from '@/services/navigationCleanup';
import { pointFromNavigationEvent, withinHotelRadius, HOTEL_RADII,
  DEFAULT_HOTEL_RADIUS, type GpsPoint, type HotelRadius } from '@/services/hotelGeo';

import { saveNavigationParams } from '@/services/navigationReturn';

import {
  CameraPerspective,
  DisplayOptions,
  MapViewController,
  NavigationSessionStatus,
  NavigationView,
  NavigationViewController,
  RouteStatus,
  TravelMode,
  useNavigation,
} from '@googlemaps/react-native-navigation-sdk';



type GpsMode = 'simulated' | 'real';
const DEFAULT_GPS_MODE: GpsMode =
  process.env.EXPO_PUBLIC_NAVIGATION_SIMULATION === 'true'
    ? 'simulated'
    : 'real';

type NavigationPhase = 'initializing' | 'waiting-gps' | 'routing' | 'navigating' | 'completed' | 'error';

export default function NavigationMap() {
  const router = useRouter();
  const { points, tripName, hotelRadius: radiusParam, showHotels: showParam, showActivities: activitiesParam, initialGpsMode } =
    useLocalSearchParams<{ points?: string; tripName?: string; hotelRadius?: string;
      showHotels?: string; showActivities?: string; initialGpsMode?: GpsMode }>();
  const hotelRadius: HotelRadius = HOTEL_RADII.includes(Number(radiusParam) as HotelRadius)
    ? Number(radiusParam) as HotelRadius : DEFAULT_HOTEL_RADIUS;
  const showHotels = showParam !== 'false';
  const showActivities = activitiesParam !== 'false';
  const { userInfo } = useAuth();


  const [navigationViewController, setNavigationViewController] =
    useState<NavigationViewController | null>(null);
  const [mapViewController, setMapViewController] = useState<MapViewController | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [markerRefreshKey, setMarkerRefreshKey] = useState(0);
  const [hasLocation, setHasLocation] = useState(false);
  const [isNavigationInitialized, setIsNavigationInitialized] = useState(false);
  const [allTourHotels, setAllTourHotels] = useState<HotelMapItem[]>([]);
  const [allTourActivities, setAllTourActivities] = useState<DbActivity[]>([]);
  const [bookedHotels, setBookedHotels] = useState<BookedHotelState>({});
  const [gpsLocation, setGpsLocation] = useState<GpsPoint | null>(null);
  const [hotelMessage, setHotelMessage] = useState('');
  const [simulationStarted, setSimulationStarted] = useState(false);
  const [simulationPaused, setSimulationPaused] = useState(false);
  const [navigationPhase, setNavigationPhase] = useState<NavigationPhase>('initializing');
  const [navigationError, setNavigationError] = useState('');
  const [setupAttempt, setSetupAttempt] = useState(0);
  const [gpsMode, setGpsMode] = useState<GpsMode>(initialGpsMode || DEFAULT_GPS_MODE);

  const gpsModeRef = useRef<GpsMode>(initialGpsMode || DEFAULT_GPS_MODE);
  const hasStartedNavigation = useRef(false);
  const pausedForHotel = useRef(false);
  const mounted = useRef(true);
  const routeRequestActive = useRef(false);
  const nextWaypointIndex = useRef(0);
  const stoppingSession = useRef(false);
  const completed = useRef(false);
  // Prevent concurrent arrival callbacks from advancing more than one stop.
  const advancingWaypoint = useRef(false);

  const {
    navigationController,
    removeAllListeners,
    setOnArrival,
    setOnLocationChanged,
    setOnRawLocationChanged,
  } = useNavigation();

  const selectedPoints = useMemo(() => parseTourStops(points), [points]);

  // Save the active road trip so it can be restored after
  // returning from Stripe Checkout via a deep link.
  useEffect(() => {
    if (!points || !selectedPoints.length) return;

    void saveNavigationParams({
      points,
      tripName: tripName ?? '',
      hotelRadius: String(hotelRadius),
      showHotels: String(showHotels),
      showActivities: String(showActivities),
      initialGpsMode: gpsMode,
    }).catch(error => {
      console.error('Could not save navigation route:', error);
    });
  }, [
    points,
    selectedPoints.length,
    tripName,
    hotelRadius,
    showHotels,
    showActivities,
    gpsMode,
  ]);

  const hotels = useMemo(() =>
    withinHotelRadius(allTourHotels, gpsLocation, hotelRadius, showHotels),
    [allTourHotels, gpsLocation, hotelRadius, showHotels]);

  const activities = useMemo(() =>
    withinHotelRadius(allTourActivities, gpsLocation, hotelRadius, showActivities),
    [allTourActivities, gpsLocation, hotelRadius, showActivities]);

  const activityByMarkerId = useMemo(() => new Map(
    activities.map(activity => [`activity-${activity.id}`, activity])
  ), [activities]);

  const hotelByMarkerId = useMemo(() => {
    const byMarker = new Map<string, HotelMapItem>();
    hotels.forEach((hotel) => byMarker.set(hotelMarkerId(hotel.code), hotel));
    return byMarker;
  }, [hotels]);


  // The Hotel Detail screen is pushed over navigation: it must NOT dispose this
  // session. Explicitly ending navigation or unmounting this screen does.
  const endNavigationSession = useCallback(async () => {
    if (stoppingSession.current) return;
    stoppingSession.current = true;
    await releaseNavigationSession(navigationController);
  }, [navigationController]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void endNavigationSession();
    };
  }, [endNavigationSession]);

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
    if (routeRequestActive.current || completed.current || stoppingSession.current) return;
    if (!selectedPoints.length) {
      setNavigationPhase('error');
      setNavigationError('This tour has no valid navigation stops.');
      return;
    }
    routeRequestActive.current = true;
    setNavigationPhase('routing');
    setNavigationError('');

    // After an intermediate arrival fails, Retry routes to the remaining stops.
    const waypoints = makeTourWaypoints(selectedPoints.slice(nextWaypointIndex.current));

    try {
      const routeStatus = await navigationController.setDestinations(waypoints, {
        routingOptions,
        displayOptions,
      });


      if (routeStatus !== RouteStatus.OK) {
        hasStartedNavigation.current = false;
        setNavigationError(`Route could not be calculated (${String(routeStatus)}).`);
        setNavigationPhase('error');
        return;
      }

      await navigationController.startGuidance();
      if (navigationViewController) {
        await navigationViewController.setNavigationUIEnabled(true);
        await navigationViewController.setFollowingPerspective(CameraPerspective.TILTED);
      }
      if (mounted.current) setNavigationPhase('navigating');
    } catch (error) {
      hasStartedNavigation.current = false;
      setNavigationPhase('error');
      setNavigationError('Unable to start guidance. Check connectivity and try again.');
      console.error('Error starting multi-stop navigation:', error);
    } finally {
      routeRequestActive.current = false;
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
      if (!active) return;
      if (!hasPermission) {
        setNavigationError('Location permission is required for navigation.');
        setNavigationPhase('error');
        return;
      }

      const initialized = await initializeNavigation();
      if (!active) return;
      if (!initialized) {
        setNavigationError('Navigation SDK initialization failed.');
        setNavigationPhase('error');
        return;
      }

      await navigationController.startUpdatingLocation();
      if (!active) return;

      if (gpsModeRef.current === 'simulated' && selectedPoints.length > 0) {
        navigationController.simulator.simulateLocation({
          lat: selectedPoints[0].latitude,
          lng: selectedPoints[0].longitude,
        });
      } else {
        // Real GPS: a simulated position left over from the preview map would
        // otherwise hide the device location.
        navigationController.simulator.stopLocationSimulation();
      }

      if (mounted.current) {
        setIsNavigationInitialized(true);
        setNavigationPhase('waiting-gps');
      }
    }

    setupNavigation().catch((error) => {
      console.error('Navigation setup failed:', error);
      if (active && mounted.current) {
        setNavigationError('Unable to initialise device location.');
        setNavigationPhase('error');
      }
    });
    return () => {
      active = false;
    };
  }, [initializeNavigation, navigationController, requestPermissions, selectedPoints, setupAttempt]);

  useEffect(() => {
    setOnArrival(async (event) => {
      if (stoppingSession.current || completed.current || advancingWaypoint.current) return;
      advancingWaypoint.current = true;
      try {
        if (event.isFinalDestination) {
          completed.current = true;
          if (mounted.current) setNavigationPhase('completed');
          await navigationController.stopGuidance();
          return;
        }

        // A stop has already been reached. If advancing fails, Retry should
        // calculate a new route from the NEXT stop, not the completed stop.
        nextWaypointIndex.current = Math.min(
          nextWaypointIndex.current + 1,
          selectedPoints.length - 1,
        );
        // Android SDK 0.16.x can omit routeStatus. The helper only rejects
        // explicit failures and still propagates rejected native calls.
        await advanceToNextTourStop(navigationController, RouteStatus.OK);
        if (gpsMode === 'simulated' && simulationStarted) {
          navigationController.simulator.simulateLocationsAlongExistingRoute({ speedMultiplier: 5 });
        }
        if (mounted.current) {
          setNavigationError('');
          setNavigationPhase('navigating');
        }
      } catch (error) {
        hasStartedNavigation.current = false;
        if (mounted.current) {
          setNavigationPhase('error');
          setNavigationError('Could not continue to the next tour stop. Retry to recalculate.');
        }
        console.error('Could not continue multi-stop route:', error);
      } finally {
        advancingWaypoint.current = false;
      }
    });
    const onLocation = (event: unknown) => {
      const point = pointFromNavigationEvent(event);
      if (mounted.current && point) {
        setHasLocation(true);
        // Location updates move the nearby-hotel bubble in real and simulator modes.
        setGpsLocation((previous) => previous &&
          Math.abs(previous.latitude - point.latitude) < 0.00001 &&
          Math.abs(previous.longitude - point.longitude) < 0.00001 ? previous : point);
      }
    };
    setOnLocationChanged(onLocation);
    // On a real device the road-snapped callback above only fires once a route
    // exists; the raw GPS callback fires immediately, so guidance can start.
    setOnRawLocationChanged(onLocation);

    return () => removeAllListeners();
  }, [
    navigationController,
    removeAllListeners,
    setOnArrival,
    setOnLocationChanged,
    setOnRawLocationChanged,
    gpsMode,
    simulationStarted,
    selectedPoints.length,
  ]);

  useEffect(() => {
    if (isNavigationInitialized && hasLocation && !hasStartedNavigation.current &&
        navigationPhase === 'waiting-gps') {
      hasStartedNavigation.current = true;
      void startNavigation();
    }
  }, [hasLocation, isNavigationInitialized, navigationPhase, startNavigation]);

  const retryNavigation = useCallback(() => {
    if (routeRequestActive.current || stoppingSession.current) return;
    setNavigationError('');
    if (!isNavigationInitialized || !hasLocation) {
      setNavigationPhase('initializing');
      setSetupAttempt((previous) => previous + 1);
      return;
    }
    hasStartedNavigation.current = true;
    void startNavigation();
  }, [hasLocation, isNavigationInitialized, startNavigation]);


  // Select the Hotelbeds catalogue pool ONCE per curated tour. Movement and
  // 1/5/10/25 km range switches operate on this pool locally, without API calls.
  useEffect(() => {
    let active = true;
    if (!selectedPoints.length) { setAllTourHotels([]); return; }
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
  }, [selectedPoints]);

  // Query the DB only when the selected tour changes; movement is filtered locally.
  useEffect(() => {
    let active = true;
    if (!selectedPoints.length) { setAllTourActivities([]); return; }
    getTourActivities(selectedPoints)
      .then(items => { if (active) setAllTourActivities(items); })
      .catch(error => {
        if (active) setAllTourActivities([]);
        console.warn('Activity database unavailable', error);
      });
    return () => { active = false; };
  }, [selectedPoints]);

  useFocusEffect(useCallback(() => {
    let active = true;
    getBookedHotelStates(userInfo?.email)
      .then((states) => { if (active) setBookedHotels(states); })
      .catch((error) => {
        console.warn('Booked hotel status lookup failed', error);
        if (active) setBookedHotels({});
      });
    return () => { active = false; };
  }, [userInfo?.email]));


  useFocusEffect(
    useCallback(() => {
      // The existing navigation-resume effect handles the
      // refresh after returning from a hotel booking.
      if (!pausedForHotel.current) {
        setMarkerRefreshKey(previous => previous + 1);
      }
    }, [])
  );

  useHotelMarkers({
    controller: mapViewController,
    ready: mapReady,
    hotels,
    activities,
    bookedHotels,
    refreshKey: markerRefreshKey,
  });

  const openMapItem = useCallback(
    async (marker: { id: string }) => {
      const hotel = hotelByMarkerId.get(marker.id);
      const activity = activityByMarkerId.get(marker.id);
      if (!hotel && !activity) return;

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
      if (!hotel) return;
      router.push({
        pathname: '/hotelDetail',
        params: {
          hotelCode: hotel.code,
          checkIn: hotel.checkIn ?? '',
          checkOut: hotel.checkOut ?? '',
          hotelName: hotel.name,
          hotelStars: hotel.categoryName, // Hotelbeds category label, e.g. "THREE".

          // Pass the price displayed on the clicked marker
          markerPrice: hotel.price == null ? '' : String(hotel.price),
          markerCurrency: hotel.currency ?? '',
          rateKey: hotel.rateKey ?? '',
          roomName: hotel.roomName ?? '',
        },
      });
    },
    [hotelByMarkerId, activityByMarkerId, navigationController, router, gpsMode, simulationPaused, simulationStarted],
  );

  // Returning from hotel/product flow resumes the same route instead of building a
  // second navigation session.
  useFocusEffect(
    useCallback(() => {
      if (!pausedForHotel.current) return;

      pausedForHotel.current = false;

      if (completed.current || stoppingSession.current) return;

      let active = true;

      // Resume guidance first, then redraw the native map markers.
      void navigationController.startGuidance()
        .catch((error) => {
          console.error('Could not resume guidance:', error);
        })
        .finally(() => {
          if (active) {
            setMarkerRefreshKey(previous => previous + 1);
          }
        });

      if (gpsMode === 'simulated' && simulationStarted) {
        navigationController.simulator.resumeLocationSimulation();
        setSimulationPaused(false);
      }

      return () => {
        active = false;
      };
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
      // Re-route from the new position once the next GPS fix arrives.
      hasStartedNavigation.current = false;
      if (!completed.current) setNavigationPhase('waiting-gps');

      // Reset the movement simulation controls.
      setSimulationStarted(false);
      setSimulationPaused(false);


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
          primaryDayModeThemeColor: MAP_THEME.yellow,
          headerDistanceValueTextColor: MAP_THEME.navy,
          headerInstructionsFirstRowTextSize: '20f', // SDK bridge expects a string size
        }}
        iOSStylingOptions={{
          navigationHeaderPrimaryBackgroundColor: MAP_THEME.yellow,
          navigationHeaderDistanceValueTextColor: MAP_THEME.navy,
        }}
        onMapReady={() => {
          setMapReady(true);
          setMarkerRefreshKey(previous => previous + 1);
        }}
        onMarkerClick={openMapItem}
        onMarkerInfoWindowTapped={openMapItem}
        onNavigationViewControllerCreated={setNavigationViewController}
        onMapViewControllerCreated={setMapViewController}
      />

      <Text style={{ color: MAP_THEME.navy, fontWeight: 'bold', textAlign: 'center', paddingTop: 6 }}>
        {tripName}
      </Text>
      <Text style={{ color: '#64748b', textAlign: 'center', fontSize: 12 }}>
        {showHotels ? `${hotels.length} hotels within ${hotelRadius} km of ${gpsMode === 'real' ? 'device GPS' : 'simulated GPS'}` : 'Hotels hidden'}
        {showActivities ? ` · ${activities.length} DB activities` : ''}
        {gpsLocation ? '' : ' · waiting for a GPS position'}
        {hotelMessage ? ` · ${hotelMessage}` : ''}
      </Text>
      {navigationPhase === 'error' && (
        <View style={{ alignItems: 'center', padding: 8 }}>
          <Text accessibilityRole="alert" style={{ color: MAP_THEME.danger }}>{navigationError}</Text>
          <TouchableOpacity onPress={retryNavigation} style={{ backgroundColor: MAP_THEME.yellow, borderRadius: 8, padding: 10, marginTop: 5 }}>
            <Text style={{ color: MAP_THEME.navy, fontWeight: '700' }}>Retry navigation</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={{
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 8,
      }}>
        <Text style={{ color: MAP_THEME.navy, marginRight: 12 }}>
          GPS: {gpsMode === 'simulated' ? 'Simulated' : 'Device'}
        </Text>

        <TouchableOpacity
          disabled={!isNavigationInitialized}
          onPress={toggleGpsMode}
          style={{
            padding: 11,
            backgroundColor: MAP_THEME.yellow,
            borderRadius: 8,
          }}
        >
          <Text style={{ color: MAP_THEME.navy, fontWeight: 'bold' }}>
            Switch to {gpsMode === 'simulated'
              ? 'Real GPS'
              : 'Simulated GPS'}
          </Text>
        </TouchableOpacity>
      </View>


      <View style={{ flexDirection: 'row', justifyContent: 'space-around', padding: 10 }}>
        <TouchableOpacity
          onPress={() => { void endNavigationSession().then(() => router.back()); }}
          style={{ padding: 11, backgroundColor: MAP_THEME.yellow, borderRadius: 8 }}
        >
          <Text style={{ color: MAP_THEME.navy, fontWeight: 'bold' }}>Back</Text>
        </TouchableOpacity>

        {gpsMode === 'real' ? null : !simulationStarted ? (
          <TouchableOpacity
            onPress={startSimulation}
            style={{ padding: 11, backgroundColor: MAP_THEME.yellow, borderRadius: 8 }}
          >
            <Text style={{ color: MAP_THEME.navy, fontWeight: 'bold' }}>Simulate</Text>
          </TouchableOpacity>
        ) : simulationPaused ? (
          <TouchableOpacity
            onPress={resumeSimulation}
            style={{ padding: 11, backgroundColor: MAP_THEME.yellow, borderRadius: 8 }}
          >
            <Text style={{ color: MAP_THEME.navy, fontWeight: 'bold' }}>Resume</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={pauseSimulation}
            style={{ padding: 11, backgroundColor: MAP_THEME.yellow, borderRadius: 8 }}
          >
            <Text style={{ color: MAP_THEME.navy, fontWeight: 'bold' }}>Pause</Text>
          </TouchableOpacity>
        )}

        {gpsMode === 'simulated' && <TouchableOpacity
          onPress={resetSimulationLocation}
          style={{ padding: 11, backgroundColor: MAP_THEME.yellow, borderRadius: 8 }}
        >
          <Text style={{ color: MAP_THEME.navy, fontWeight: 'bold' }}>Reset</Text>
        </TouchableOpacity>}
      </View>
    </SafeAreaView>
  );
}