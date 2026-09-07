import { View,Text, Button, Alert, StyleSheet } from 'react-native';
import { router, useRouter } from 'expo-router';
export default function adventure(){
    const goTomap = () => {
        router.navigate('/(tabs)/map');
    };
    return (
         <View>

        <Text>The Content of adventure show here</Text>        
        <Button
            title=" Start"
            color="#FFBD00"
            onPress={goTomap}         
        />
        </View>
    );
}