import {Text, View, TextInput, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { request, PERMISSIONS, RESULTS } from 'react-native-permissions';
import { Snackbar } from 'react-native-snackbar';

import {
  NavigationView,
  useNavigation,
  NavigationSessionStatus,
  RouteStatus,
  TravelMode,
  DisplayOptions,
  ArrivalEvent,
  MapViewController,
  NavigationViewController,
  CameraPerspective,
} from '@googlemaps/react-native-navigation-sdk';


export default function navigationMap() {

    const [mapViewController, setMapViewController] = useState<MapViewController | null>(null);
    const [navigationViewController, setNavigationViewController] = useState<NavigationViewController | null>(null);

    const [hasLocation, setHasLocation] = useState(false);
    const [arePermissionsApproved, setArePermissionsApproved] = useState(false);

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
            setArePermissionsApproved(true);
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
            const waypoint = {
                title: 'The Three Sisters',
                position: {
                    lat: -33.7316911,
                    lng: 150.3119516,
                },
            };

            const routingOptions = {
                travelMode: TravelMode.DRIVING,
                avoidFerries: false,
                avoidTolls: false,
            };

            const displayOptions: DisplayOptions = {
                showDestinationMarkers: true,
            };

            const routeStatus = await navigationController.setDestinations(
                [waypoint],
                { routingOptions, displayOptions }
            );
            console.log('Route status:', routeStatus);


            // Check route status
            console.log('Route status:', routeStatus);
            if (routeStatus !== RouteStatus.OK) {
                console.error('Could not calculate route:', routeStatus);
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


            // Simulate travelling along the route
            console.log('Starting route simulation');
            navigationController.simulator.simulateLocationsAlongExistingRoute({
                speedMultiplier: 5,
            });


        } catch (error) {
            console.error('Error starting navigation', error);
        }
    }, [navigationController, navigationViewController]);

    // Add Navigation Listeners
    useEffect(() => {
        setOnArrival((event: ArrivalEvent) => {
            if (event.isFinalDestination) {
            console.log('Final destination reached');
            navigationController.stopGuidance();
            } else {
            console.log('Continuing to the next destination');
            navigationController.continueToNextDestination();
            navigationController.startGuidance();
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
    ]);

    // Initialize the SDK and provide a fake location:
    useEffect(() => {
        const setupNavigation = async () => {
            const hasPermission = await requestPermissions();
            if (!hasPermission) return;

            const initialized = await initializeNavigation();
            if (!initialized) return;

            console.log('Starting location updates');
            navigationController.startUpdatingLocation();

            console.log('Setting simulated location');

            navigationController.simulator.simulateLocation({
                lat: -33.7125,
                lng: 150.3119,
            });

            // Give the native Navigation SDK a moment to accept the
            // simulated location before calculating the route.
            await new Promise(resolve => setTimeout(resolve, 1000));

            console.log('Starting navigation directly');
            await startNavigation();
        };

        setupNavigation();
    }, [
        initializeNavigation,
        navigationController,
        startNavigation,
    ]);



    // Respond to hasLocation
    /*
    useEffect(() => {
        if (!hasLocation) {
            return;
        }

        startNavigation();
    }, [hasLocation, startNavigation]);
    */

    return (

        <SafeAreaView style={{ flex: 1 }}>
            <Text>Turn-by-turn Nagivation Map.</Text>

            <NavigationView
                style={{ 
                    flex: 1,
                    height: '75%'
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
                onMapViewControllerCreated={setMapViewController}
                onNavigationViewControllerCreated={setNavigationViewController}
            />
        </SafeAreaView>
        
        
    );
}