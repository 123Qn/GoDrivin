import { Tabs, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { View, Pressable } from 'react-native';

export default function TabLayout() {
  return (
    <View style={{ flex: 1 }}>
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

        <Tabs.Screen name="adventure" options={{ title: 'Adventure' ,href: null }} />

        <Tabs.Screen name="booking" options={{ href: null }} />

        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profile',
            tabBarIcon: ({ color, size }) => <Ionicons name="person" size={size} color={color} />,
          }}
        />

        <Tabs.Screen name="engine" options={{ href: null }} />
      </Tabs>

      <Pressable
        onPress={() => router.push('/adventure')}
        style={{
          position: 'absolute',
          bottom: 28,
          left: '50%',
          marginLeft: -28,
          width: 56,
          height: 56,
          borderRadius: 28,
          backgroundColor: '#FFBD00',
          justifyContent: 'center',
          alignItems: 'center',
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.2,
          shadowRadius: 4,
          elevation: 5,
        }}
      >
        <Ionicons name="compass" size={26} color="#fff" />
      </Pressable>
    </View>
  );
}