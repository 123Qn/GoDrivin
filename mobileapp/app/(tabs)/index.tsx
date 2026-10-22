import { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ImageBackground, ActivityIndicator, FlatList, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { router } from 'expo-router';
import HighlightCard from '@/components/HighlightCard';
import { fetchRoadTrips, slugifyRegionName, type RoadTrip } from '@/services/adventureStages';
import { tripCoverImage } from '@/lib/tripImages';

const ADVENTURE_DETAIL_PATH = '/adventureDetail'; // route of the AdventureDetail screen
const STAGE_ID_SA = 4;
const STAGE_ID_NSW = 5;
const MAX_HIGHLIGHTS = 5;

const tripImage = (t: RoadTrip) => tripCoverImage(slugifyRegionName(t.region));

type Poi = RoadTrip['pointsOfInterest'][number];

function distanceKm(a: Poi, b: Poi) {
  const rad = (d: number) => (Number(d) * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const tripKm = (t: RoadTrip) =>
  t.pointsOfInterest.slice(1).reduce((sum, p, i) => sum + distanceKm(t.pointsOfInterest[i], p), 0);

function shortDescription(t: RoadTrip) {
  const text = (t as any).description || t.pointsOfInterest[0]?.description || '';
  return text || `A self-drive journey through ${t.region}.`;
}

function stageFor(t: RoadTrip) {
  const lng = Number(t.pointsOfInterest[0]?.longitude);
  return lng < 141 ? STAGE_ID_SA : STAGE_ID_NSW;
}
export default function HomeScreen() {
  const [fontsLoaded] = useFonts({
    'CenturyGothic': require('@/assets/fonts/centurygothic.ttf'),
    'CenturyGothic-Bold': require('@/assets/fonts/centurygothic_bold.ttf'),
  });
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const [trips, setTrips] = useState<RoadTrip[] | null>(null);
  const [error, setError] = useState('');
  const [listHeight, setListHeight] = useState(0);

  // Highlights = trips with the most stops first.
  useEffect(() => {
    // The backend only returns trips when it gets a selectedRegionId, so ask for each region
    Promise.all(
      ['blue-mountains', 'south-coast', 'north-coast'].map((id) =>
        fetch(`${process.env.EXPO_PUBLIC_API_URL}/api/roadtrips/?selectedRegionId=${id}`)
          .then((r) => r.json() as Promise<RoadTrip[]>)
          .then((list) => list.map((t) => ({ ...t, regionId: id }))) // remember which region id it came from
          .catch(() => [] as RoadTrip[])
      )
    ).then((lists) => {
      const sorted = lists.flat().sort((a, b) => b.pointsOfInterest.length - a.pointsOfInterest.length);
      sorted.length ? setTrips(sorted.slice(0, MAX_HIGHLIGHTS)) : setError('No road trips found');
    });
  }, []);
  const openTrip = (t: RoadTrip) =>
    router.push({
      pathname: ADVENTURE_DETAIL_PATH as any,
      params: { stageId: String(stageFor(t)), regionId: (t as any).regionId ?? slugifyRegionName(t.region), label: t.region },
    });

  if (!fontsLoaded) {
    return (
      <View className="flex-1 justify-center items-center">
        <ActivityIndicator size="large" color="#13456D" />
      </View>
    );
  }
  const cardWidth = screenWidth * 0.75;
  return (
    <View className="flex-1 bg-[#F6F7F9]">
      <ImageBackground
        source={require('@/assets/images/hero.png')}
        style={{ height: 220 + insets.top }}
        className="justify-center items-center"
        resizeMode="cover"
      >
        <View className="absolute inset-0 bg-black/25" />
        <View className="items-center px-6" style={{ paddingTop: insets.top }}>
          <Text className="text-white text-[22px] text-center mb-4" style={{ lineHeight: 30 }}>
            Inspirational Self-Drive Journeys
          </Text>
          <TouchableOpacity
            className="bg-[#FFBD00] py-3 px-6 rounded-[20px]"
            onPress={() => router.navigate('/(tabs)/adventure')}
          >
            <Text className="font-gothic-bold text-[#12365D] text-[13px] tracking-[0.5px]">
              START YOUR ROAD TRIP ADVENTURE
            </Text>
          </TouchableOpacity>
        </View>
      </ImageBackground>



      <View className="flex-1 pt-5 pb-4 items-center">
        <Text className="font-gothic-bold text-[20px] text-[#12365D] mb-6 px-5">Highlighted Drives</Text>

        {trips ? (
          <View className="flex-1" onLayout={(e) => setListHeight(e.nativeEvent.layout.height)}>
            {listHeight > 0 && (
              <FlatList
                horizontal
                data={trips}
                keyExtractor={(t) => t.name}
                showsHorizontalScrollIndicator={false}
                snapToInterval={cardWidth + 12}
                decelerationRate="fast"
                contentContainerStyle={{ paddingHorizontal: 20 }}
                ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
                renderItem={({ item: t }) => (
                  <HighlightCard
                    width={cardWidth}
                    height={listHeight - 12}
                    onPress={() => openTrip(t)}
                    item={{
                      title: t.name,
                      region: t.region,
                      description: shortDescription(t),
                      image: tripImage(t),
                      stopCount: t.pointsOfInterest.length,
                      distanceKm: tripKm(t),
                    }}
                  />
                )}
              />
            )}
          </View>
        ) : error ? (
          <Text className="font-gothic text-[14px] text-gray-500 px-5">Couldn't load highlights ({error})</Text>
        ) : (
          <ActivityIndicator className="py-10" color="#13456D" />
        )}
      </View>
    </View>
  );
}