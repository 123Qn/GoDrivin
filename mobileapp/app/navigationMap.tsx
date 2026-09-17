import { Platform, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { request, PERMISSIONS, RESULTS } from 'react-native-permissions';
import { Snackbar } from 'react-native-snackbar';   // need to fix?
import { useRouter } from 'expo-router';

import {
  NavigationView,
  useNavigation,
  NavigationSessionStatus,
  RouteStatus,
  TravelMode,
  DisplayOptions,
  NavigationViewController,
  CameraPerspective,
  MapViewController,
} from '@googlemaps/react-native-navigation-sdk';





export default function NavigationMap() {

    const [navigationViewController, setNavigationViewController] = useState<NavigationViewController | null>(null);
    const [mapViewController, setMapViewController] = useState<MapViewController | null>(null);
    const [hasLocation, setHasLocation] = useState(false);
    const [isNavigationInitialized, setIsNavigationInitialized] = useState(false);
    const hasStartedNavigation = useRef(false);
    const currentWaypointIndex = useRef(0);
    const simulationEnabled = process.env.EXPO_PUBLIC_NAVIGATION_SIMULATION === 'true';

    // for buttons controlling the simulation
    const [simulationStarted, setSimulationStarted] = useState(false);
    const [simulationPaused, setSimulationPaused] = useState(false);
    const [hotelMarkersVisible, setHotelMarkersVisible] = useState(false);


    const [mapReady, setMapReady] = useState(false);

    // for back button
    const router = useRouter();


    const { points, tripName } = useLocalSearchParams<{
        points?: string;
        tripName?: string;
    }>();

    const selectedPoints = useMemo(() => {
        if (!points) return [];

        try {
            const parsed = JSON.parse(points);
            return Array.isArray(parsed) ? parsed : [];
        } catch (error) {
            console.error('Could not parse selected trip points:', error);
            return [];
        }
    }, [points]);

    const { 
        navigationController,
        removeAllListeners,
        setOnArrival,
        setOnRouteChanged,
        setOnNavigationReady,
        setOnLocationChanged,
        setOnRawLocationChanged,
     } = useNavigation();


    // Define permission request handler
    const requestPermissions = async () => {
        const permission = Platform.OS === 'android' 
            ? PERMISSIONS.ANDROID.ACCESS_FINE_LOCATION 
            : PERMISSIONS.IOS.LOCATION_WHEN_IN_USE;

        const result = await request(permission);

        if (result === RESULTS.GRANTED) {
            return true;
        } else {
            Snackbar.show({
                text: 'Location permissions are required to use navigation.',
                duration: Snackbar.LENGTH_SHORT,
            });
            return false;
        }
    };

    // Initialise Navigation    ---------------------------------------------------
    const initializeNavigation = useCallback(async () => {
        const termsAccepted = await navigationController.showTermsAndConditionsDialog();

        if (!termsAccepted) {
            console.log('User declined terms');
            return false;
        }

        const status = await navigationController.init();

        switch (status) {
            case NavigationSessionStatus.OK:
                console.log('Navigation initialized successfully');
                return true;

            case NavigationSessionStatus.NOT_AUTHORIZED:
                console.error('API key not authorized');
                break;

            case NavigationSessionStatus.TERMS_NOT_ACCEPTED:
                console.error('Terms not accepted');
                break;

            case NavigationSessionStatus.LOCATION_PERMISSION_MISSING:
                console.error('Location permission required');
                break;

            case NavigationSessionStatus.NETWORK_ERROR:
                console.error('Network error');
                break;

            default:
                console.error('Unknown error:', status);
        }

        return false;
    }, [navigationController]);

    // Start Navigation    --------------------------------------------------------
    const startNavigation = useCallback(async () => {
        try {
            if (selectedPoints.length === 0) {
                Snackbar.show({
                    text: 'No trip stops were selected.',
                    duration: Snackbar.LENGTH_SHORT,
                });
                return;
            }

            const validPoints = selectedPoints.filter((point) => (
                typeof point.name === 'string' &&
                Number.isFinite(Number(point.latitude)) &&
                Number.isFinite(Number(point.longitude)) &&
                Number(point.latitude) >= -90 &&
                Number(point.latitude) <= 90 &&
                Number(point.longitude) >= -180 &&
                Number(point.longitude) <= 180
            ));

            if (validPoints.length !== selectedPoints.length) {
                console.error('Invalid selected trip coordinates:', selectedPoints);
            }

            const waypoints = validPoints.map((point) => ({
                title: point.name,
                vehicleStopover: false,
                position: {
                    lat: Number(point.latitude),
                    lng: Number(point.longitude),
                },
            }));

            if (waypoints.length === 0) {
                Snackbar.show({
                    text: 'The selected trip has no valid stops.',
                    duration: Snackbar.LENGTH_SHORT,
                });
                return;
            }

            currentWaypointIndex.current = 0;

            const routingOptions = {
                travelMode: TravelMode.DRIVING,
                avoidFerries: false,
                avoidTolls: false,
            };

            const displayOptions: DisplayOptions = {
                showDestinationMarkers: true,
            };

            const routeStatus = await navigationController.setDestinations(
                [waypoints[0]],
                { routingOptions, displayOptions }
            );

            // Check route status
            console.log('Route status:', routeStatus);
            if (routeStatus !== RouteStatus.OK) {
                console.error(
                    'Could not calculate route. Check GPS, waypoint coordinates, and API authorization:',
                    routeStatus,
                    waypoints
                );
                return;
            }


            // Begin turn-by-turn guidance
            console.log('Starting guidance');
            await navigationController.startGuidance();

            // Set up camera
            if (navigationViewController) {
                await navigationViewController.setNavigationUIEnabled(true);
                await navigationViewController.setFollowingPerspective(
                    CameraPerspective.TILTED
                );
            }



        } catch (error) {
            console.error('Error starting navigation', error);
        }
    }, [navigationController, navigationViewController, selectedPoints]);

    // Add Navigation Listeners
    useEffect(() => {
        setOnArrival(() => {
            if (currentWaypointIndex.current >= selectedPoints.length - 1) {
            console.log('Final destination reached');
            navigationController.stopGuidance();
            } else {
            const nextWaypointIndex = currentWaypointIndex.current + 1;
            const nextPoint = selectedPoints[nextWaypointIndex];

            if (!nextPoint) {
                navigationController.stopGuidance();
                return;
            }

            currentWaypointIndex.current = nextWaypointIndex;
            console.log('Routing to next selected stop:', nextPoint.name);
            navigationController.setDestination(
                {
                    title: nextPoint.name,
                    vehicleStopover: false,
                    position: {
                        lat: Number(nextPoint.latitude),
                        lng: Number(nextPoint.longitude),
                    },
                },
                {
                    routingOptions: {
                        travelMode: TravelMode.DRIVING,
                        avoidFerries: false,
                        avoidTolls: false,
                    },
                    displayOptions: { showDestinationMarkers: true },
                }
            ).then((nextRouteStatus) => {
                if (nextRouteStatus !== RouteStatus.OK) {
                    console.error('Could not calculate next route:', nextRouteStatus);
                    return;
                }

                navigationController.startGuidance();
                if (simulationEnabled) {
                    navigationController.simulator.simulateLocationsAlongExistingRoute({
                        speedMultiplier: 5,
                    });
                }
            }).catch((error) => {
                console.error('Error calculating next route:', error);
            });
            }
        });
        setOnRouteChanged(() => console.log('Route changed'));
        setOnNavigationReady(() => console.log('Navigation ready'));

        setOnLocationChanged((location) => {
            console.log('Location:', location);
            setHasLocation(true);
        });

        setOnRawLocationChanged((event) => {
            console.log('RAW location:', event);
        });

        // On cleanup, removeAllListeners() clears all at once.
        // Alternatively, clear individual listeners: setOnArrival(null)
        return () => removeAllListeners();
        }, [
        navigationController,
        setOnArrival,
        setOnRouteChanged,
        setOnNavigationReady,
        setOnLocationChanged,
        setOnRawLocationChanged,
        removeAllListeners,
        selectedPoints,
        simulationEnabled,
    ]);

    // Initialize the SDK, then calculate the route through the selected stops.
    useEffect(() => {
        const setupNavigation = async () => {
            const hasPermission = await requestPermissions();
            if (!hasPermission) return;

            const initialized = await initializeNavigation();
            if (!initialized) return;

            console.log('Starting location updates');
            navigationController.startUpdatingLocation();

            // GPS location: Katoomba
            if (simulationEnabled && selectedPoints.length > 0) {
                navigationController.simulator.simulateLocation({
                    lat: -33.7125,  
                    lng: 150.3119,
                });
            }

            setIsNavigationInitialized(true);
        };

        setupNavigation();
    }, [
        initializeNavigation,
        navigationController,
        selectedPoints,
        simulationEnabled,
    ]);

    useEffect(() => {
        if (isNavigationInitialized && hasLocation && !hasStartedNavigation.current) {
            hasStartedNavigation.current = true;
            startNavigation();
        }
    }, [hasLocation, isNavigationInitialized, startNavigation]);


    const startSimulation = () => {
        console.log('Starting route simulation');

        navigationController.simulator.simulateLocationsAlongExistingRoute({
            speedMultiplier: 5,
        });

        setSimulationStarted(true);
        setSimulationPaused(false);
    };

    const pauseSimulation = () => {
        console.log('Pausing route simulation');

        navigationController.simulator.pauseLocationSimulation();

        setSimulationPaused(true);
    };

    const resumeSimulation = () => {
        console.log('Resuming route simulation');

        navigationController.simulator.resumeLocationSimulation();

        setSimulationPaused(false);
    };

    const resetSimulationLocation = () => {
        console.log('Resetting simulated location');

        navigationController.simulator.stopLocationSimulation();

        // GPS location: Katoomba
        navigationController.simulator.simulateLocation({
            lat: -33.7125, 
            lng: 150.3119,
        });

        setSimulationStarted(false);
        setSimulationPaused(false);
    };

    // CHANGE THIS TO USE DATABASE 
    // Add markers to map on button press 
    const toggleHotelMarkers = async () => {
        if (!mapViewController) {
            return;
        }

        if (hotelMarkersVisible) {
            // Remove the markers
            mapViewController.removeMarker('hotel-1');
            mapViewController.removeMarker('hotel-2');
            mapViewController.removeMarker('hotel-3');
            mapViewController.removeMarker('hotel-4');
            mapViewController.removeMarker('hotel-5');
            mapViewController.removeMarker('hotel-6');

            setHotelMarkersVisible(false);
        } else {
            // Add the markers
            await mapViewController.addMarker({
                id: 'hotel-1',
                position: {
                    lat: -33.729613,
                    lng: 150.312062,
                },
                title: 'Mountain View Hotel',
                snippet: '$119',
            });

            await mapViewController.addMarker({
                id: 'hotel-2',
                position: {
                    lat: -33.728953,
                    lng: 150.308938,
                },
                title: 'Blue Peak Inn',
                snippet: '$483',
            });

            await mapViewController.addMarker({
                id: 'hotel-3',
                position: {
                    lat: -33.722407,
                    lng: 150.309011,
                },
                title: 'Green Valley Hotel',
                snippet: '$113',
            });

            await mapViewController.addMarker({
                id: 'hotel-4',
                position: {
                    lat: -33.713110,
                    lng: 150.330030,
                },
                title: 'Katoomba Lodge',
                snippet: '$206',
            });

            await mapViewController.addMarker({
                id: 'hotel-5',
                position: {
                    lat: -33.713110,
                    lng: 150.330030,
                },
                title: 'Lumina Hotel',
                snippet: '$162',
            });

            await mapViewController.addMarker({
                id: 'hotel-6',
                position: {
                    lat: -33.719337,
                    lng: 150.328583,
                },
                title: 'Highview Hotel',
                snippet: '$251',
            });

            setHotelMarkersVisible(true);
        }
    };




    return (

        <SafeAreaView style={{ flex: 1 }}>

            <NavigationView
                style={{ 
                    flex: 1,
                    height: '70%'
                 }}
                androidStylingOptions={{
                    primaryDayModeThemeColor: '#34eba8',
                    headerDistanceValueTextColor: '#76b5c5',
                    headerInstructionsFirstRowTextSize: '20f',
                }}
                iOSStylingOptions={{
                    navigationHeaderPrimaryBackgroundColor: '#34eba8',
                    navigationHeaderDistanceValueTextColor: '#76b5c5',
                }}
                onMapReady={() => console.log('Map is ready')}
                onRecenterButtonClick={() => console.log('Recenter button clicked')}
                onNavigationViewControllerCreated={setNavigationViewController}
                onMapViewControllerCreated={(controller) => {setMapViewController(controller)
      }}
            />

            <Text style={{ color: '#12365D', fontWeight: 'bold', textAlign: 'center' }} >
                {tripName}
            </Text>

            <View
                style={{
                    flexDirection: 'row',
                    justifyContent: 'space-around',
                    padding: 10,
                }}
            >

                <TouchableOpacity 
                    onPress={() => router.back()}
                    style={{
                        padding: 12,
                        backgroundColor: '#FFBD00',
                        borderRadius: 8,
                    }}
                >
                    <Text style={{ color: '#12365D', fontWeight: 'bold' }} >Previous Page</Text>
                </TouchableOpacity>

                {!simulationStarted && (
                    <TouchableOpacity
                        onPress={startSimulation}
                        style={{
                            padding: 12,
                            backgroundColor: '#FFBD00',
                            borderRadius: 8,
                        }}
                    >
                        <Text style={{ color: '#12365D', fontWeight: 'bold' }} >Start</Text>
                    </TouchableOpacity>
                )}

                {simulationStarted && !simulationPaused && (
                    <TouchableOpacity
                        onPress={pauseSimulation}
                        style={{
                            padding: 11,
                            backgroundColor: '#FFBD00',
                            borderRadius: 8,
                        }}
                    >
                        <Text style={{ color: '#12365D', fontWeight: 'bold' }} >Pause</Text>
                    </TouchableOpacity>
                )}

                {simulationStarted && simulationPaused && (
                    <TouchableOpacity
                        onPress={resumeSimulation}
                        style={{
                            padding: 11,
                            backgroundColor: '#FFBD00',
                            borderRadius: 8,
                        }}
                    >
                        <Text style={{ color: '#12365D', fontWeight: 'bold' }} >Resume</Text>
                    </TouchableOpacity>
                )}

                <TouchableOpacity
                    onPress={toggleHotelMarkers}
                    style={{
                        padding: 11,
                        backgroundColor: '#FFBD00',
                        borderRadius: 8,
                    }}
                >
                    <Text
                        style={{
                            color: '#12365D',
                            fontWeight: 'bold',
                        }}
                    >
                        {hotelMarkersVisible ? 'Hide Hotels' : 'Show Hotels'}
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={resetSimulationLocation}
                    style={{
                        padding: 11,
                        backgroundColor: '#ff3434',
                        borderRadius: 8,
                    }}
                >
                    <Text style={{ color: '#12365D', fontWeight: 'bold' }} >Reset</Text>
                </TouchableOpacity>


            </View>


        </SafeAreaView>
 
        
    );
}