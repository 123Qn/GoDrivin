import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { View, StyleSheet, Pressable } from 'react-native';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: '#007AFF' },
        headerTintColor: '#fff',
        headerTitleAlign: 'center',
        tabBarStyle: { height: 60, paddingBottom: 8 },
        tabBarActiveTintColor: '#007AFF',
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Main',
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
      <View style={styles.fabWrapper}>
        <Ionicons name="leaf" size={26} color="#fff" />
      </View>
    ),
    tabBarButton: (props) => (
      <Pressable {...props} android_ripple={null} style={styles.fabButton} />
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

const styles = StyleSheet.create({
  fabButton: {
    top: -20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fabWrapper: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFBD00',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
});