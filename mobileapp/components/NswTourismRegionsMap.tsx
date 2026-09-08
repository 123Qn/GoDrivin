// Source: https://github.com/magda-io/magda-regions (LGA_2023.ndjson).
// Map boundary data © Australian Bureau of Statistics,
// licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)

import { useState } from 'react';
import Svg, { Path } from 'react-native-svg';
import { NSW_VIEWBOX, NSW_TOURISM_REGIONS } from '@/data/nswTourismRegions';

type Props = {
  onRegionPress: (regionId: string, label: string) => void;
};

export default function NswTourismRegionsMap({ onRegionPress }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const handlePress = (regionId: string, label: string) => {
    setSelectedId(regionId);
    onRegionPress(regionId, label);
  };

  return (
    <Svg viewBox={NSW_VIEWBOX} width="100%" height="100%">
      {NSW_TOURISM_REGIONS.map((region) => (
        <Path
          key={region.id}
          d={region.path}
          fill={selectedId === region.id ? '#FFBD00' : '#00A7BD'}
          stroke="#fff"
          strokeWidth={1}
          onPress={() => handlePress(region.id, region.label)}
        />
      ))}
    </Svg>
  );
}