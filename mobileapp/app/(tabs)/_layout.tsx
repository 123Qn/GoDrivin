import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { View, Pressable } from 'react-native';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: '#007AFF' },
        headerTintColor: '#fff',
        headerTitleAlign: 'center',
        tabBarStyle: { height: 60, paddingBottom: 8 },
        tabBarActiveTintColor: '#007AFF',
        sceneStyle: { backgroundColor: '#F7F7F7' },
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
          title: 'Adventure', // shows in the header bar
          tabBarLabel: () => null, // hides only the tab bar label under the icon
          tabBarIcon: () => (
            <View className="w-14 h-14 rounded-full bg-[#FFBD00] justify-center items-center shadow-md">
              <Ionicons name="leaf" size={26} color="#fff" />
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