import { useEffect, useState, type ReactElement } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, Image, Switch } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchRoadTrips, slugifyRegionName, RoadTrip } from '@/services/adventureStages';
import NswTourismRegionsMap from '@/components/maps/NswTourismRegionsMap';
import SaTourismRegionsMap from '@/components/maps/SaTourismRegionsMap';
import { useTrip } from '@/context/TripContext';
import { poiImage } from '@/lib/tripImages';

const STAGE_ID_SA = 4;
const STAGE_ID_NSW = 5;

type SubMapComponent = (props: { onRegionPress: (id: string, label: string) => void; initialSelectedId?: string }) => ReactElement;

type StageConfig = {
  MapComponent: SubMapComponent;
  defaultRegionId: string;
  defaultRegionLabel: string;
};

const STAGE_CONFIG: Record<number, StageConfig> = {
  [STAGE_ID_NSW]: {
    MapComponent: NswTourismRegionsMap,
    defaultRegionId: 'blue-mountains',
    defaultRegionLabel: 'Blue Mountains',
  },
  [STAGE_ID_SA]: {
    MapComponent: SaTourismRegionsMap,
    defaultRegionId: 'adelaide',
    defaultRegionLabel: 'Adelaide',
  },
};

export default function AdventureDetail() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { startTrip } = useTrip();
  const { stageId, label, regionId } = useLocalSearchParams<{ stageId?: string; label?: string; regionId?: string }>();

  const numericStageId = stageId ? Number(stageId) : null;
  const stageConfig = numericStageId !== null ? STAGE_CONFIG[numericStageId] : undefined;
  const hasSubMap = !!stageConfig;

  const [roadTrips, setRoadTrips] = useState<RoadTrip[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedRegionId, setSelectedRegionId] = useState<string>(
    regionId || stageConfig?.defaultRegionId || ''
  );
  const [selectedRegionLabel, setSelectedRegionLabel] = useState<string>(
    (regionId && label) || stageConfig?.defaultRegionLabel || ''
  );


  useEffect(() => {
    if (!hasSubMap || !selectedRegionId) return;

    let isMounted = true;

    setRoadTrips(null);
    setLoadError(null);

    async function loadRoadTrips() {
      try {
        const trips = await fetchRoadTrips(selectedRegionId);

        if (isMounted) {
          setRoadTrips(trips);
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Failed to load trip data';

        if (isMounted) {
          setLoadError(message);
        }
      }
    }

    loadRoadTrips();

    return () => {
      isMounted = false;
    };
  }, [selectedRegionId, hasSubMap]);



  useEffect(() => {
    // Opened from the Home highlights with a regionId: keep that region instead of the default
    if (stageConfig && !regionId) {
      setSelectedRegionId(stageConfig.defaultRegionId);
      setSelectedRegionLabel(stageConfig.defaultRegionLabel);
    }
  }, [numericStageId, regionId]);

  const [expandedPoiName, setExpandedPoiName] = useState<string | null>(null);

  const togglePoi = (name: string) => {
    setExpandedPoiName((current) => (current === name ? null : name));
  };

  const selectedTrip =
    hasSubMap && roadTrips
      ? roadTrips[0] ?? null
      : null;

  // track enable points
  const [enabledPoiNames, setEnabledPoiNames] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (selectedTrip) {
      setEnabledPoiNames(new Set(selectedTrip.pointsOfInterest.map((p) => p.name)));
    } else {
      setEnabledPoiNames(new Set());
    }
  }, [selectedTrip]);

  const togglePoiEnabled = (name: string) => {
    setEnabledPoiNames((current) => {
      const next = new Set(current);
      if (next.has(name)) {
        next.delete(name);
      } else {
        next.add(name);
      }
      return next;
    });
  };

  const handleStart = () => {
    if (!selectedTrip) return;

    startTrip();

    const points = selectedTrip.pointsOfInterest
      .filter((point) => enabledPoiNames.has(point.name))
      .map((point) => ({
        name: point.name,
        latitude: point.latitude,
        longitude: point.longitude,
      }));

    router.navigate({
      pathname: '/(tabs)/map',
      params: {
        tripName: selectedTrip.name,
        points: JSON.stringify(points),
        stageId: stageId ?? '',        
      label: selectedRegionLabel,   
      },
    });
  };

  const handleRegionPress = (id: string, regionLabel: string) => {
    setSelectedRegionId(id);
    setSelectedRegionLabel(regionLabel);
  };

  const isLoading = hasSubMap && roadTrips === null && !loadError;
  const hasContentForSelectedRegion = hasSubMap && !!selectedTrip;

  const underDevelopmentTitle = hasSubMap ? selectedRegionLabel : (label ?? 'This region');

  const enabledCount = enabledPoiNames.size;
  const noPointsSelected = enabledCount === 0;

  return (
    <View className="flex-1 bg-white">
      {/* Header */}
      <View className="bg-[#0B2E5C] pt-14 pb-4 px-4 flex-row items-center">
        <TouchableOpacity onPress={() => router.navigate('/(tabs)/adventure')} className="w-16 z-10">
          <Text className="font-gothic text-white text-base">Back</Text>
        </TouchableOpacity>
        <Text
          pointerEvents="none"
          className="font-gothic-bold text-white text-lg flex-1 text-center -ml-16"
        >
          Adventure
        </Text>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      >
        {hasSubMap && stageConfig && (
          <>
            <View className="items-center mt-4 px-6" style={{ height: 260 }}>
              <stageConfig.MapComponent onRegionPress={handleRegionPress} initialSelectedId={selectedRegionId} />
            </View>

            <Text className="font-gothic-bold text-base text-[#0B2E5C] text-center mt-2 mb-1">
              {selectedRegionLabel}
            </Text>
          </>
        )}

        {loadError ? (
          <View className="items-center justify-center px-6 py-12">
            <MaterialCommunityIcons name="wifi-off" size={48} color="#9CA3AF" />
            <Text className="font-gothic-bold text-lg text-gray-500 mt-4 text-center">
              Couldn't load trip data
            </Text>
            <Text className="font-gothic text-sm text-gray-400 mt-2 text-center">
              {loadError}
            </Text>
          </View>
        ) : isLoading ? (
          <View className="items-center justify-center px-6 py-12">
            <ActivityIndicator size="large" color="#0B2E5C" />
          </View>
        ) : !hasContentForSelectedRegion ? (
          <View className="items-center justify-center px-6 py-12">
            <Text className="font-gothic-bold text-xl text-[#0B2E5C] mb-2 text-center">
              {underDevelopmentTitle}
            </Text>
            <MaterialCommunityIcons name="hammer-wrench" size={48} color="#9CA3AF" />
            <Text className="font-gothic-bold text-lg text-gray-500 mt-4 text-center">
              Under Development
            </Text>
            <Text className="font-gothic text-sm text-gray-400 mt-2 text-center">
              Content for this region is coming soon.
            </Text>
          </View>
        ) : (
          <>
            {/* Trip header */}
            <View className="px-5 mt-5 mb-4 pb-4 border-b border-gray-200 flex-row items-end justify-between">
              <Text className="font-gothic-bold text-xl text-[#0B2E5C] flex-1 pr-4">
                {selectedTrip!.name}
              </Text>

              <TouchableOpacity
                onPress={handleStart}
                disabled={noPointsSelected}
                className={`rounded-full px-4 py-2 flex-row items-center ${noPointsSelected ? 'bg-gray-300' : 'bg-[#FFBD00]'
                  }`}
              >
                <MaterialCommunityIcons name="compass-outline" size={16} color="#12365D" />
                <Text className="font-gothic-bold text-xs text-[#12365D] ml-1">
                  Start
                </Text>
              </TouchableOpacity>
            </View>

            {noPointsSelected && (
              <Text className="font-gothic text-xs text-red-400 px-5 -mt-2 mb-3">
                Turn on at least one point to start the trip.
              </Text>
            )}

            {/* Point of interest list */}
            <View className="px-5">
              {selectedTrip!.pointsOfInterest.map((point, index) => {
                const isExpanded = expandedPoiName === point.name;
                const isLast = index === selectedTrip!.pointsOfInterest.length - 1;
                const isEnabled = enabledPoiNames.has(point.name);

                return (
                  <View
                    key={point.name}
                    className={isLast ? '' : 'border-b border-gray-100'}
                  >
                    <View className="flex-row items-center py-3">
                      <TouchableOpacity
                        onPress={() => togglePoi(point.name)}
                        className="flex-row items-center flex-1"
                      >
                        <View className="w-7 h-7 rounded-full bg-[#0B2E5C]/10 items-center justify-center mr-3">
                          <Text className="font-gothic-bold text-xs text-[#0B2E5C]">
                            {index + 1}
                          </Text>
                        </View>

                        <Text
                          className={`font-gothic text-sm flex-1 pr-2 ${isEnabled ? 'text-[#0B2E5C]' : 'text-gray-300'
                            }`}
                        >
                          {point.name}
                        </Text>

                        <MaterialCommunityIcons
                          name={isExpanded ? 'chevron-up' : 'chevron-down'}
                          size={18}
                          color="#9CA3AF"
                        />
                      </TouchableOpacity>

                      {/* On/Off toggle:*/}
                      <Switch
                        value={isEnabled}
                        onValueChange={() => togglePoiEnabled(point.name)}
                        trackColor={{ false: '#E5E7EB', true: '#FFBD00' }}
                        thumbColor="#ffffff"
                        style={{ marginLeft: 8 }}
                      />
                    </View>

                    {isExpanded && (
                      <View className="pl-10 pb-4">
                        <Image
                          source={poiImage(selectedRegionId, point.name)}
                          className="w-full h-[160px] rounded-xl mb-3"
                          resizeMode="cover"
                        />
                        <Text
                          className="font-gothic text-sm text-gray-600"
                          style={{ lineHeight: 20 }}
                        >
                          {point.description}
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}