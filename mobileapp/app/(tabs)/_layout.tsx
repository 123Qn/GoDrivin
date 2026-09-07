import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { View, Pressable } from 'react-native';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: '#0B2E5C' },
        headerTintColor: '#fff',
        headerTitleAlign: 'center',
        headerTitleStyle: {
          fontFamily: 'CenturyGothic-Bold',
          fontSize: 18,
        },
        tabBarStyle: { height: 60, paddingBottom: 8 },
        tabBarActiveTintColor: '#ffbd00',
        sceneStyle: { backgroundColor: '#f7f7f7' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => <Ionicons name="home" size={size} color={color} />,
        }}
      />

      <Tabs.Screen
        name="map"
        options={{
          title: 'Map',
          tabBarIcon: ({ color, size }) => <Ionicons name="map" size={size} color={color} />,
        }}
      />

      <Tabs.Screen
        name="adventure"
        options={{
          title: 'Adventure',
          tabBarLabel: () => null,
          tabBarIcon: () => (
            <View className="w-11 h-11 rounded-full bg-[#FFBD00] justify-center items-center shadow-md">
              <Ionicons name="compass" size={26} color="#fff" />
            </View>
          ),
          tabBarButton: (props) => (
            <Pressable {...props} android_ripple={null} className="-top-5 justify-center items-center" />
          ),
        }}
      />

      <Tabs.Screen
        name="booking"
        options={{
          title: 'Booking',
          tabBarIcon: ({ color, size }) => <Ionicons name="book" size={size} color={color} />,
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => <Ionicons name="person" size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}