import { View, Text, TouchableOpacity } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';


//
// CHANGE STYLING TO USE TAILWIND!
//


export default function PaymentSuccessScreen() {
    const router = useRouter();

    const { session_id } = useLocalSearchParams<{
        session_id?: string;
    }>();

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

            <TouchableOpacity
                className="self-start self-center bg-[#FFBD00] py-3 px-6 rounded-[20px]"
                onPress={() => router.replace('/')}
            >
                <Text className="font-gothic-bold text-[#12365D] text-[16px] tracking-[0.5px]">Home Screen</Text>
            </TouchableOpacity>
        </View>
    );
}