import { View, Text, Image, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { FontAwesome5 } from '@expo/vector-icons';

const IMAGE_WIDTH = 430;
const IMAGE_HEIGHT = 430;
const IMAGE_ASPECT_RATIO = IMAGE_WIDTH / IMAGE_HEIGHT;

const STAGES = [
  { id: 1, label: 'Western Australia', top: 0, left: 0, width: 39, height: 100 },
  { id: 2, label: 'Northern Territory', top: 0, left: 39, width: 22, height: 47 },
  { id: 3, label: 'Queensland', top: 0, left: 61, width: 38, height: 53 },
  { id: 4, label: 'South Australia', top: 47, left: 39, width: 29, height: 53 },
  { id: 5, label: 'New South Wales', top: 53, left: 68, width: 31, height: 20 },
  { id: 6, label: 'Victoria', top: 73, left: 68, width: 31, height: 12 },
  { id: 7, label: 'Tasmania', top: 85, left: 68, width: 31, height: 15 },
];

const SOCIAL_LINKS = [
  { id: 'facebook', icon: 'facebook-f', url: 'https://facebook.com/godrivin' },
  { id: 'twitter', icon: 'twitter', url: 'https://twitter.com/godrivin' },
  { id: 'linkedin', icon: 'linkedin-in', url: 'https://linkedin.com/company/godrivin' },
  { id: 'instagram', icon: 'instagram', url: 'https://instagram.com/godrivin' },
  { id: 'blog', icon: 'blogger-b', url: 'https://godrivin.com/blog' },
];

export default function Adventure() {
  const router = useRouter();

  const handleStagePress = (stageId: number) => {
    const stage = STAGES.find(s => s.id === stageId);
    router.push(`/adventureDetail?stageId=${stageId}&label=${encodeURIComponent(stage?.label ?? '')}`);
  };

  const handleSocialPress = (url: string) => {
    console.log('Open social link:', url);
  };

  return (
    <View className="flex-1">
      <View className="mt-3">
        <Text className="font-gothic text-2xl text-center mt-5 ">
          Australia
        </Text>

        <View className="mx-4 mb-4 relative" style={{ aspectRatio: IMAGE_ASPECT_RATIO }}>
          <Image
            source={require('@/assets/images/australiaMap.png')}
            style={{ width: '100%', height: '100%' }}
            resizeMode="contain"
          />

          {STAGES.map((stage) => (
            <TouchableOpacity
              key={stage.id}
              onPress={() => handleStagePress(stage.id)}
              activeOpacity={0.6}
              style={{
                position: 'absolute',
                top: `${stage.top}%`,
                left: `${stage.left}%`,
                width: `${stage.width}%`,
                height: `${stage.height}%`,
              }}
              className="items-center justify-center"
            />
          ))}
        </View>
        <View className="mx-4 mb-4 relative items-center justify-center">
          <Text className="font-gothic text-lg text-center">
            Please Select A State For Your Adventure
          </Text>
        </View>
      </View>

      {/* Footer */}
      <View className="items-center pb-8 px-6">
        <Image
          source={require('@/assets/images/footer.png')}
          className="w-[120px] h-[120px] self-center -ml-4"
          resizeMode="contain"
        />

        <Text className="font-gothic text-sm text-gray-800 mb-1">Contact us</Text>
        <Text className="font-gothic text-sm text-gray-800 mb-4">
          support@godrivin.com.au
        </Text>
        <Text className="font-gothic text-sm text-gray-500 mb-[5px]">Follow us...</Text>
        <View className="flex-row gap-3 mb-3">
          {SOCIAL_LINKS.map((social) => (
            <TouchableOpacity
              key={social.id}
              onPress={() => handleSocialPress(social.url)}
              className="w-9 h-9 rounded-full bg-[#F4B400] items-center justify-center"
            >
              <FontAwesome5 name={social.icon} size={16} color="#1a1a1a" />
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </View>
  );
}