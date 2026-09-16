import {Text, View, TextInput, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useCallback, useEffect, useState } from 'react';

import {
  NavigationView,
  useNavigation,
  NavigationSessionStatus,
  TravelMode,
  DisplayOptions,
  ArrivalEvent,
  MapViewController,
  NavigationViewController,
} from '@googlemaps/react-native-navigation-sdk';


export default function navigationMap() {

    const { navigationController,
            removeAllListeners,
            setOnArrival,
            setOnRouteChanged,
            setOnNavigationReady,
     } = useNavigation();

    // Initialise Navigation    ---------------------------------------------------

    const initializeNavigation = useCallback(async () => {
    // First show Terms and Conditions dialog (uses options from NavigationProvider)
    const termsAccepted = await navigationController.showTermsAndConditionsDialog();

    if (!termsAccepted) {
        console.log('User declined terms');
        return;
    }

    // Initialize the navigation session and check the status
    const status = await navigationController.init();
    
    switch (status) {
        case NavigationSessionStatus.OK:
        console.log('Navigation initialized successfully');
        break;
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

            await navigationController.setDestinations(
                [waypoint],
                { routingOptions, displayOptions }
            );

            await navigationController.startGuidance();

        } catch (error) {
            console.error('Error starting navigation', error);
        }
    }, [navigationController]);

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

        // On cleanup, removeAllListeners() clears all at once.
        // Alternatively, clear individual listeners: setOnArrival(null)
        return () => removeAllListeners();
        }, [
        navigationController,
        setOnArrival,
        setOnRouteChanged,
        setOnNavigationReady,
        removeAllListeners,
    ]);

    return (

        <SafeAreaView>
            <Text>Turn-by-turn Nagivation Map.</Text>

            <NavigationView
                mapId="your-map-id-here" // Optional: Your map ID configured in Google Cloud Console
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