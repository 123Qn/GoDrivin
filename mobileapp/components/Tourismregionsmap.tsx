import { useState } from 'react';
import Svg, { Path } from 'react-native-svg';

export type TourismRegion = {
  id: string;
  label: string;
  path: string;
};

type Props = {
  viewBox: string;
  regions: TourismRegion[];
  onRegionPress: (regionId: string, label: string) => void;
  initialSelectedId?: string; // Added to fix issue of blue mountains tile not being yellow by default
  selectedFill?: string;
  defaultFill?: string;
  stroke?: string;
  strokeWidth?: number;
};

export default function TourismRegionsMap({
  viewBox,
  regions,
  onRegionPress,
  initialSelectedId,
  selectedFill = '#FFBD00',
  defaultFill = '#00A7BD',
  stroke = '#fff',
  strokeWidth = 1,
}: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedId ?? null
  );

  const handlePress = (regionId: string, label: string) => {
    setSelectedId(regionId);
    onRegionPress(regionId, label);
  };

  return (
    <Svg viewBox={viewBox} width="100%" height="100%">
      {regions.map((region) => (
        <Path
          key={region.id}
          d={region.path}
          fill={selectedId === region.id ? selectedFill : defaultFill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          onPress={() => handlePress(region.id, region.label)}
        />
      ))}
    </Svg>
  );
}