import {Text, View, TextInput, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NavigationView } from '@googlemaps/react-native-navigation-sdk';

import React from 'react';
import {
  NavigationProvider,
  TaskRemovedBehavior,
} from '@googlemaps/react-native-navigation-sdk';


export default function BasicScreenTemplate() {


    return (
        <NavigationProvider
            termsAndConditionsDialogOptions={{
                title: 'Terms and Conditions',
                companyName: 'Your Company Name',
                showOnlyDisclaimer: false,
                uiParams: { // Optional UI customization
                backgroundColor: '#FFFFFF',
                titleColor: 'rgba(0,0,0,1)',
                },
            }}
            taskRemovedBehavior={TaskRemovedBehavior.CONTINUE_SERVICE}
        >
            {/* Add your application components here */}
            <SafeAreaView>
                <Text>Turn-by-turn Nagivation Map.</Text>
            </SafeAreaView>
            

        </NavigationProvider>

        
    );
}