import { View, Text, TouchableOpacity, ImageBackground, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { router } from 'expo-router';

export default function HomeScreen() {
  const [fontsLoaded] = useFonts({
    'CenturyGothic': require('@/assets/fonts/centurygothic.ttf'),
    'CenturyGothic-Bold': require('@/assets/fonts/centurygothic_bold.ttf'),
  });
  const insets = useSafeAreaInsets();

  const handleStartAdventure = () => {
    router.navigate('/(tabs)/adventure');
  };

  const handleNavigationButton = () => {
    router.navigate('../navigationMap');
  };

  if (!fontsLoaded) {
    return (
      <View className="flex-1 justify-center items-center">
        <ActivityIndicator size="large" color="#13456D" />
      </View>
    );
  }

  return (
    <View className="flex-1">
      <ImageBackground
        source={require('@/assets/images/hero.png')}
        style={{ height: 220 + insets.top }}
        className="justify-center items-center"
        resizeMode="cover"
      >
        <View className="absolute inset-0 bg-black/25" />

        <View className="items-center px-6" style={{ paddingTop: insets.top }}>
          <Text
            className="text-white text-[22px] text-center mb-4"
            style={{ lineHeight: 30 }}
          >
            Inspirational Self-Drive Journeys
          </Text>

          <TouchableOpacity
            className="bg-[#F4B400] py-3 px-6 rounded-[20px]"
            onPress={handleStartAdventure}
          >
            <Text className="font-gothic-bold text-[#222] text-[13px] tracking-[0.5px]">
              START YOUR ROAD TRIP ADVENTURE
            </Text>
          </TouchableOpacity>
        </View>
      </ImageBackground>

      <View className="flex-1 justify-center items-center">
        <Text className="font-gothic text-lg">
          This is the MAIN content of the Home Screen
        </Text>
      </View>

      {/*
      <View>
           <TouchableOpacity
            className="bg-[#F4B400] py-3 px-6 rounded-[20px]"
            onPress={handleNavigationButton}
          >
            <Text className="font-gothic-bold text-[#222] text-[13px] tracking-[0.5px]">
              Navigation SDK Map
            </Text>
          </TouchableOpacity>       
      </View>
      */}
    </View>
  );
}