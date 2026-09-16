import {Text, View, TextInput, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NavigationView } from '@googlemaps/react-native-navigation-sdk';

import React from 'react';
import {
  NavigationProvider,
  TaskRemovedBehavior,
} from '@googlemaps/react-native-navigation-sdk';


export default function navigationMap() {


    return (

        <SafeAreaView>
            <Text>Turn-by-turn Nagivation Map.</Text>
        </SafeAreaView>
        
        
    );
}