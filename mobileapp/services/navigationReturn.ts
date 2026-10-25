
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@godrivin/active-navigation-route';

export type SavedNavigationParams = {
  points: string;
  tripName: string;
  hotelRadius: string;
  showHotels: string;
  showActivities: string;
  initialGpsMode: 'simulated' | 'real';
};

export async function saveNavigationParams(
  params: SavedNavigationParams
): Promise<void> {
  await AsyncStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(params)
  );
}

export async function loadNavigationParams():
  Promise<SavedNavigationParams | null> {

  const stored = await AsyncStorage.getItem(STORAGE_KEY);

  if (!stored) return null;

  try {
    const params = JSON.parse(stored);

    if (
      !params ||
      typeof params.points !== 'string' ||
      !params.points.trim()
    ) {
      return null;
    }

    return params as SavedNavigationParams;
  } catch {
    return null;
  }
}

export async function clearNavigationParams(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
