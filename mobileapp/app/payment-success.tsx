import { useEffect, useRef, useState } from 'react'; // ADDED
import { View, Text, TouchableOpacity } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';


//
// CHANGE STYLING TO USE TAILWIND!
//

const API_URL = process.env.EXPO_PUBLIC_API_URL; // ADDED


export default function PaymentSuccessScreen() {
    const router = useRouter();

    const { session_id } = useLocalSearchParams<{
        session_id?: string;
    }>();

    // ADDED: status of the confirmation email
    const [emailStatus, setEmailStatus] = useState('Sending confirmation email...');
    const requested = useRef(false);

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
            <Text style={{ fontSize: 24, fontWeight: 'bold' }}>
                Payment successful
            </Text>

            <Text style={{ marginTop: 10 }}>
                Thank you for your payment.
            </Text>

            {session_id && (
                <Text style={{ marginTop: 10 }}>
                    Session: {session_id}
                </Text>
            )}

            {/* ADDED */}
            <Text style={{ marginTop: 10, textAlign: 'center' }}>
                {emailStatus}
            </Text>

            <TouchableOpacity
                className="self-start self-center bg-[#FFBD00] py-3 px-6 rounded-[20px]"
                onPress={() => router.replace('/navigationMap')}
            >
                <Text className="font-gothic-bold text-[#12365D] text-[16px] tracking-[0.5px]">Return to Map</Text>
            </TouchableOpacity>
        </View>
    );
}