import { useEffect, useRef, useState } from 'react'; // ADDED
import { View, Text, TouchableOpacity } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { markBookingReceived } from '@/lib/bookingStorage';
import { loadNavigationParams } from '@/services/navigationReturn';
import { MaterialCommunityIcons } from '@expo/vector-icons';


const API_URL = process.env.EXPO_PUBLIC_API_URL; 




export default function PaymentSuccessScreen() {
    const router = useRouter();
    const { userInfo } = useAuth();

    const {
        session_id, order_number, status, hotel_reference,
        hotel_name, address, room_name, check_in, check_out, total,
    } = useLocalSearchParams<{
        session_id?: string;
        order_number?: string;
        status?: string;
        hotel_reference?: string;
        hotel_name?: string;
        address?: string;
        room_name?: string;
        check_in?: string;
        check_out?: string;
        total?: string;
    }>();

    // Booking details sent by the backend in the success link (same as the email)
    const linkDetails = {
        hotelName: hotel_name ?? '',
        address: address ?? '',
        roomName: room_name ?? '',
        checkIn: check_in ?? '',
        checkOut: check_out ?? '',
        total: total ?? '',
    };

    // ADDED: status of the confirmation email
    const [emailStatus, setEmailStatus] = useState('Sending confirmation email...');
    const requested = useRef(false);

    const returnToMap = async () => {
    try {
        const savedParams = await loadNavigationParams();

        console.log('Restoring navigation route:', {
        tripName: savedParams?.tripName,
        hasPoints: Boolean(savedParams?.points),
        });

        if (savedParams) {
        router.dismissTo({
            pathname: '/navigationMap',
            params: savedParams,
        });
        } else {
        console.warn(
            'No saved navigation route found. Returning without parameters.'
        );

        router.dismissTo('/navigationMap');
        }
    } catch (error) {
        console.error('Could not restore navigation route:', error);
        router.dismissTo('/navigationMap');
    }
    };


    // The booking reference arrives in the link from the success page: save it straight away
    useEffect(() => {
        if (!session_id || !order_number || status !== 'CONFIRMED') return;
        markBookingReceived(userInfo?.email, session_id, order_number, hotel_reference, linkDetails)
            .catch((error) => console.log('Could not save received booking:', error));
    }, [session_id, order_number, status]);

    // ADDED: ask the backend to send the confirmation email (backend checks with Stripe that it's paid)
    useEffect(() => {
        if (!session_id || requested.current) return;
        requested.current = true;

        fetch(`${API_URL}/api/payment/send-confirmation/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ session_id }),
        })
            .then(async (res) => {
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Could not send email');

                // Backup: save the booking here too, in case the link had no booking reference
                if (data.orderNumber) {
                    markBookingReceived(userInfo?.email, session_id, data.orderNumber, data.hotelbedsReference, linkDetails)
                        .catch((error) => console.log('Could not save received booking:', error));
                }

                setEmailStatus(
                    data.sent
                        ? `A confirmation email has been sent to ${data.email}.`
                        : 'Your confirmation email has already been sent.'
                );
            })
            .catch((err) => {
                setEmailStatus(err instanceof Error ? err.message : 'Could not send email');
            });
    }, [session_id]);

    return (
        <View
            style={{
                flex: 1,
                justifyContent: 'center',
                alignItems: 'center',
                padding: 20,
            }}
        >

            {/* White tick in green circle */}
            <View className="w-20 h-20 bg-[#02cf02] rounded-full items-center justify-center">
                <MaterialCommunityIcons name="check" size={60} color="white" />
            </View>
            
            <Text className="font-gothic-bold text-[24px] text-[#12365D] mt-3.5">
                Payment successful!
            </Text>


            <Text className="font-gothic text-[14px] text-[#12365D] mt-5">
                Thank you for your payment.
            </Text>

            {!!order_number && (
                <Text className="font-gothic-bold  text-[#12365D] mt-2.5">
                    Booking reference: {order_number}
                </Text>
            )}


            {/* ADDED */}
            <Text className="font-gothic text-[14px] text-[#12365D] text-center mt-5">
                {emailStatus}
            </Text>

            {!!order_number && (
                <Text className="font-gothic text-[14px] text-[#12365D] text-center mt-5">
                    Your booking info is also available on your profile page.
                </Text>
            )}

            <TouchableOpacity
                className="self-start self-center bg-[#FFBD00] my-4 py-3 px-6 rounded-[20px]"
                onPress={() => { void returnToMap(); }}
            >
                <Text className="font-gothic-bold text-[#12365D] text-[16px] tracking-[0.5px]">Return to Map</Text>
            </TouchableOpacity>
        </View>
    );
}