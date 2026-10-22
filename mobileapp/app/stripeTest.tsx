import React, { useState } from 'react';
import {
    Text,
    View,
    TouchableOpacity,
    ScrollView,
    Linking,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/build/Ionicons';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export default function StripePaymentScreen() {
    const router = useRouter();

    const {
        hotelCode, hotelName, address, city, roomName, checkIn, checkOut, price, currency,
        firstName, lastName, userAddress, email, phone,
    } = useLocalSearchParams<{
        hotelCode?: string;
        hotelName?: string;
        address?: string;
        city?: string;
        roomName?: string;
        checkIn?: string;
        checkOut?: string;
        price?: string;
        currency?: string;
        firstName?: string;
        lastName?: string;
        userAddress?: string;
        email?: string;
        phone?: string;
    }>();

    const paymentAmount = Number(price);
    const displayCurrency = (currency || 'AUD').toUpperCase();
    const [loading, setLoading] = useState(false);

    const handlePayPress = async () => {
        if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
            Alert.alert('Invalid amount', 'This booking has no valid price.');
            return;
        }

        setLoading(true);
        try {
            const response = await fetch(`${API_URL}/api/create-checkout-session/`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    booking_id: `${hotelCode}-${Date.now()}`,
                    amount: paymentAmount,
                    currency: displayCurrency.toLowerCase(),
                    hotel_name: hotelName,
                    hotel_code: hotelCode,
                    address,
                    room_name: roomName,
                    check_in: checkIn,
                    check_out: checkOut,
                    guest: {
                        first_name: firstName,
                        last_name: lastName,
                        email,
                        phone,
                    },
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Unable to create Checkout session');
            }

            console.log('Checkout session:', data.session_id);
            await Linking.openURL(data.checkout_url);
        } catch (error) {
            console.error('Stripe payment error:', error);
            Alert.alert(
                'Payment error',
                error instanceof Error ? error.message : 'Something went wrong'
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <View style={{ flex: 1 }}>

<View className="bg-[#0B2E5C] pt-14 pb-4 px-4 flex-row items-center">
    {/* Title nằm dưới, không nhận touch */}
    <View
        pointerEvents="none"
        style={{ position: 'absolute', left: 0, right: 0, bottom: 16, alignItems: 'center' }}
    >
        <Text className="font-gothic-bold text-white text-[18px]">Payment</Text>
    </View>

    <TouchableOpacity
        onPress={() => router.back()}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}
    >
        <Ionicons name="arrow-back" size={20} color="#fff" />
    </TouchableOpacity>
</View>

            <SafeAreaView style={{ flex: 1 }} edges={['bottom']}>
                <ScrollView contentContainerStyle={{ padding: 20 }}>

                    {/* Booking */}
                    <Text className="self-center font-gothic-bold text-[#12365D] text-[20px] tracking-[0.5px]">
                        {hotelName || 'Hotel booking'}
                    </Text>
                    {!!address && (
                        <Text className="self-center font-gothic text-[#64748b] text-center mt-1">
                            {[address, city].filter(Boolean).join(', ')}
                        </Text>
                    )}
                    {!!roomName && (
                        <Text className="self-center font-gothic-bold text-[#334155] text-[16px] mt-2">
                            {roomName}
                        </Text>
                    )}
                    {!!checkIn && !!checkOut && (
                        <Text className="self-center font-gothic text-[#64748b] mt-1">
                            {checkIn} → {checkOut} · 2 adults
                        </Text>
                    )}

                    {/* Guest */}
                    <View className="mt-6 p-4 rounded-[12px] border border-[#cbd5e1]">
                        <Text className="font-gothic-bold text-[#12365D] text-[16px] mb-2">Guest details</Text>
                        <Text className="font-gothic text-[#334155]">Name: {firstName} {lastName}</Text>
                        {!!userAddress && <Text className="font-gothic text-[#334155]">Address: {userAddress}</Text>}
                        <Text className="font-gothic text-[#334155]">Email: {email}</Text>
                        {!!phone && <Text className="font-gothic text-[#334155]">Phone: {phone}</Text>}
                    </View>

                    {/* Amount */}
                    <View className="items-center" style={{ padding: 16 }}>
                        <Text className="font-gothic-bold text-[#12365D] text-[16px] tracking-[0.5px]">Total</Text>
                        <Text className="font-gothic-bold text-[#12365D] text-[22px] tracking-[0.5px]">
                            {displayCurrency} {Number.isFinite(paymentAmount) ? paymentAmount.toFixed(2) : '--'}
                        </Text>
                    </View>

                    <TouchableOpacity
                        className="self-center bg-[#FFBD00] py-3 px-6 rounded-[20px]"
                        onPress={handlePayPress}
                        disabled={loading}
                        style={{ opacity: loading ? 0.6 : 1 }}
                    >
                        {loading
                            ? <ActivityIndicator color="#12365D" />
                            : <Text className="font-gothic-bold text-[#12365D] text-[16px] tracking-[0.5px]">Pay Now</Text>}
                    </TouchableOpacity>

                </ScrollView>
            </SafeAreaView>
        </View>
    );
}