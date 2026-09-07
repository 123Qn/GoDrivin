import { View, Text, Image, TouchableOpacity, ScrollView } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { STAGE_DETAILS, PointOfInterest } from '@/components/adventureStages';

export default function AdventureDetail() {
  const router = useRouter();
  const { stageId } = useLocalSearchParams<{ stageId?: string }>();

  const numericStageId = stageId ? Number(stageId) : null;
  const detail = numericStageId ? STAGE_DETAILS[numericStageId] : null;

  const handleStart = (point: PointOfInterest) => {
    // TODO: pass point.route to the map screen once that's ready
    console.log('Start pressed for:', point.title, 'route:', point.route);
  };

  const handleShare = (point: PointOfInterest) => {
    console.log('Share pressed for:', point.title);
  };

  return (
    <View className="flex-1 bg-white">
      {/* Header */}
      <View className="bg-[#0B2E5C] pt-14 pb-4 px-4 flex-row items-center">
        <TouchableOpacity onPress={() => router.back()} className="w-16 z-10">
          <Text className="font-gothic text-white text-base">Back</Text>
        </TouchableOpacity>
        <Text
          pointerEvents="none"
          className="font-gothic-bold text-white text-lg flex-1 text-center -ml-16"
        >
          Adventure
        </Text>
      </View>

      {!detail ? (
        <View className="flex-1 items-center justify-center px-6">
          <MaterialCommunityIcons name="hammer-wrench" size={48} color="#9CA3AF" />
          <Text className="font-gothic-bold text-lg text-gray-500 mt-4 text-center">
            Under Development
          </Text>
          <Text className="font-gothic text-sm text-gray-400 mt-2 text-center">
            Content for this region is coming soon.
          </Text>
        </View>
      ) : (
        <ScrollView className="flex-1">
          {/* Region summary at the top */}
          <View className="items-center mt-4">
            <Image
              source={detail.regionMapImage}
              className="w-[220px] h-[150px]"
              resizeMode="contain"
            />
            <Image
              source={require('@/assets/images/australiaMap.png')}
              className="w-[100px] h-[70px] mt-2"
              resizeMode="contain"
            />
          </View>

          <View className="px-5 mt-4 mb-2">
            <Text className="font-gothic-bold text-lg text-[#0B2E5C] mb-2">
              {detail.regionTitle}
            </Text>
            <Text className="font-gothic text-sm text-gray-700 mb-3" style={{ lineHeight: 20 }}>
              {detail.regionSummary}
            </Text>
            <Text className="font-gothic text-sm text-gray-700" style={{ lineHeight: 20 }}>
              {detail.regionDescription}
            </Text>
          </View>

{/* One card per point of interest */}
{detail.points.map((point) => (
  <View key={point.id} className="mt-6">
    <View className="px-5 flex-row items-center mb-1">
      <MaterialCommunityIcons name="car" size={20} color="#0B2E5C" />

      <Text
        className="font-gothic-bold text-base text-[#0B2E5C] flex-1 text-center ml-2"
        style={{ lineHeight: 22 }}
      >
        {point.title}
      </Text>

      <TouchableOpacity
        onPress={() => handleStart(point)}
        className="flex-row items-center ml-2"
      >
        <MaterialCommunityIcons name="compass-outline" size={18} color="#F4700A" />
        <Text className="font-gothic-bold text-sm text-[#F4700A] ml-1">
          START
        </Text>
      </TouchableOpacity>
    </View>

    <Text
      className="font-gothic text-xs text-[#0B2E5C] text-center px-5 mb-2"
      style={{ lineHeight: 16 }}
    >
      {point.subtitle}
    </Text>

    <Image
      source={point.image}
      className="w-full h-[200px]"
      resizeMode="cover"
    />

    <View className="items-end px-5 mt-2 mb-2">
      <TouchableOpacity onPress={() => handleShare(point)}>
        <Ionicons name="share-social-outline" size={18} color="#F4700A" />
      </TouchableOpacity>
    </View>
  </View>
))}
        </ScrollView>
      )}
    </View>
  );
}