import { Tabs, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTrip } from '@/context/TripContext';

function CustomTabButton({ children, onPress }: any) {
  return (
    <Pressable
      onPress={onPress}
      android_ripple={null}
      style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'transparent',
      }}
    >
      {children}
    </Pressable>
  );
}

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const { tripStarted } = useTrip();
  const TAB_BAR_CONTENT_HEIGHT = Platform.OS === 'ios' ? 49 : 56;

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
        tabBarStyle: {
          height: TAB_BAR_CONTENT_HEIGHT + insets.bottom,
          paddingBottom: insets.bottom,
          paddingTop: 6,
          backgroundColor: '#ffffff',
          borderTopWidth: 0,
          elevation: 8,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.05,
          shadowRadius: 4,
        },
        tabBarActiveTintColor: '#ffbd00',
        tabBarInactiveTintColor: '#8e8e93',
        tabBarLabelStyle: {
          fontSize: 11,
          fontFamily: 'CenturyGothic',
          marginTop: 2,
        },
        tabBarButton: (props) => <CustomTabButton {...props} />,
        sceneStyle: { backgroundColor: '#f7f7f7' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'home' : 'home-outline'} size={24} color={color} />
          ),
        }}
      />

      {/* Map tab display only after start map */}
      <Tabs.Screen
        name="map"
        options={{
          title: 'Map',
          href: tripStarted ? undefined : null,
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'map' : 'map-outline'} size={24} color={color} />
          ),
        }}
      />

      <Tabs.Screen
        name="adventure"
        options={{
          title: 'Adventure',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name="compass" size={24} color={color} />
          ),
        }}
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            router.push('/adventure');
          },
        }}
      />

      <Tabs.Screen name="booking" options={{ href: null }} />

      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'person' : 'person-outline'} size={24} color={color} />
          ),
        }}
      />

      <Tabs.Screen name="engine" options={{ href: null }} />
    </Tabs>
  );
}