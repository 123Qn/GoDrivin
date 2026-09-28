import React, { useState } from 'react';
import {
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Linking,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function BasicScreenTemplate() {
    //const [inputValue, setInputValue] = useState('');
    const paymentAmount = 105;


    const API_URL = process.env.EXPO_PUBLIC_API_URL;


    const handlePayPress = async () => {
        try {
            const amount = Number(paymentAmount);

            if (!Number.isFinite(amount) || amount <= 0) {
                Alert.alert('Invalid amount', 'Enter an amount greater than $0.');
                return;
            }

            const response = await fetch(
                `${API_URL}/api/create-checkout-session/`,
                {
                    method: 'POST',

                    headers: {
                        'Content-Type': 'application/json',
                    },

                    body: JSON.stringify({
                        booking_id: 'test-booking-001',
                        amount: amount,
                    }),
                }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Unable to create Checkout session');
        }

        console.log('Checkout session:', data.session_id);
        console.log('Checkout URL:', data.checkout_url);

        await Linking.openURL(data.checkout_url);

    } catch (error) {
        console.error('Stripe payment error:', error);

        Alert.alert(
            'Payment error',
            error instanceof Error
                ? error.message
                : 'Something went wrong'
        );
    }
    };




  return (
    <SafeAreaView>      

        <ScrollView>

            <View>
                <Text className="self-center font-gothic-bold text-[#222] text-[20px] tracking-[0.5px]">Stripe - Test Payment</Text>
            </View>

            <View 
                className="items-center"
                style={{
                    justifyContent: 'space-around',
                    padding: 10,
                }}
            >
                <Text className="font-gothic-bold text-[#222] text-[14px] tracking-[0.5px]">Amount: </Text>
                
                <Text className="font-gothic-bold text-[#222] text-[14px] tracking-[0.5px]">${paymentAmount} </Text>

            </View>

            <View>
                <TouchableOpacity 
                    className="self-start self-center bg-[#F4B400] py-3 px-6 rounded-[20px]"
                    onPress={handlePayPress}
                >
                    <Text className="font-gothic-bold text-[#222] text-[14px] tracking-[0.5px]">Pay Now</Text>
                </TouchableOpacity>
            </View>

        </ScrollView>

    </SafeAreaView>
  );
}
