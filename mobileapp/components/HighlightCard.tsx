import { View, Text, ImageBackground, TouchableOpacity, ImageSourcePropType } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const NAVY = '#12365D';
const YELLOW = '#F4B400';

export type Highlight = {
  title: string;
  region: string;
  description: string;
  image: ImageSourcePropType;
  stopCount: number;
  distanceKm: number;
};

type Props = {
  item: Highlight;
  width: number;
  height: number;
  onPress: () => void;
};

export default function HighlightCard({ item, width, height, onPress }: Props) {
  return (
    <TouchableOpacity
      activeOpacity={0.92}
      onPress={onPress}
      style={{
        width,
        height,
        borderRadius: 26,
        backgroundColor: '#fff', // Android needs a background to draw the shadow
        shadowColor: '#0B2E5C',
        shadowOpacity: 0.18,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 6,
      }}
    >
      {/* Full-size photo */}
      <ImageBackground
        source={item.image}
        resizeMode="cover"
        className="flex-1 justify-between p-3"
        imageStyle={{ borderRadius: 26 }}
      >
        {/* Top: region + stops */}
        <View className="flex-row justify-between">
          <View className="flex-row items-center rounded-full px-3 py-1.5 bg-black/35">
            <MaterialCommunityIcons name="map-marker" size={13} color="#fff" />
            <Text className="font-gothic text-white text-[12px] ml-1">{item.region}</Text>
          </View>
          <View className="rounded-full px-3 py-1.5" style={{ backgroundColor: YELLOW }}>
            <Text className="font-gothic-bold text-[12px]" style={{ color: NAVY }}>{item.stopCount} stops</Text>
          </View>
        </View>

        {/* Bottom: floating info panel */}
        <View className="bg-white/95 rounded-[20px] p-3.5">
          <Text className="font-gothic-bold text-[17px]" style={{ color: NAVY }} numberOfLines={1}>
            {item.title}
          </Text>
          <Text className="font-gothic text-[12px] text-[#64748b] mt-1" numberOfLines={2} style={{ lineHeight: 17 }}>
            {item.description}
          </Text>

          <View className="flex-row items-center mt-3">
            <View className="flex-row items-center flex-1">
              <MaterialCommunityIcons name="road-variant" size={16} color={NAVY} />
              <Text className="font-gothic-bold text-[13px] ml-1" style={{ color: NAVY }}>
                {item.distanceKm.toFixed(0)} km
              </Text>
              <Text className="font-gothic text-[12px] text-[#94a3b8] ml-1">self-drive</Text>
            </View>

            <View className="flex-row items-center rounded-full pl-3 pr-1 py-1" style={{ backgroundColor: NAVY }}>
              <Text className="font-gothic-bold text-white text-[12px] mr-1.5">Explore</Text>
              <View className="w-6 h-6 rounded-full items-center justify-center" style={{ backgroundColor: YELLOW }}>
                <MaterialCommunityIcons name="arrow-right" size={15} color={NAVY} />
              </View>
            </View>
          </View>
        </View>
      </ImageBackground>
    </TouchableOpacity>
  );
}