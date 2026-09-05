import { View, Text, StyleSheet, TouchableOpacity, ImageBackground, ActivityIndicator } from 'react-native';
import { useFonts } from 'expo-font';

export default function HomeScreen() {
  const [fontsLoaded] = useFonts({
    'CenturyGothic': require('@/assets/fonts/centurygothic.ttf'),
    'CenturyGothic-Bold': require('@/assets/fonts/centurygothic_bold.ttf'),
  });

  if (!fontsLoaded) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#13456D" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ImageBackground
        source={require('@/assets/images/hero.png')}
        style={styles.hero}
        resizeMode="cover"
      >
        <View style={styles.overlay} />

        <View style={styles.heroContent}>
          <Text style={styles.heroTitle}>Inspirational Self-Drive Journeys</Text>

          <TouchableOpacity style={styles.ctaButton} onPress={() => {}}>
            <Text style={styles.ctaButtonText}>START YOUR ROAD TRIP ADVENTURE</Text>
          </TouchableOpacity>
        </View>
      </ImageBackground>

      <View style={styles.body}>
        <Text style={styles.text}>This is the MAIN content of the Home Screen</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  hero: {
    height: 220,
    justifyContent: 'center',
    alignItems: 'center',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  heroContent: {
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  heroTitle: {
    fontFamily: 'CenturyGothic-Bold',
    color: '#fff',
    fontSize: 22,
    textAlign: 'center',
    marginBottom: 16,
  },
  ctaButton: {
    backgroundColor: '#F4B400',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 20,
  },
  ctaButtonText: {
    fontFamily: 'CenturyGothic-Bold',
    color: '#222',
    fontSize: 13,
    letterSpacing: 0.5,
  },
  body: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: {
    fontFamily: 'CenturyGothic',
    fontSize: 18,
  },
});