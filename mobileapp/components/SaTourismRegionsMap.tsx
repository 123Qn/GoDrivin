import { useState } from 'react';
import Svg, { Path } from 'react-native-svg';
import { SA_VIEWBOX, SA_TOURISM_REGIONS } from '@/data/southAustraliaTourismRegions';

type Props = {
  onRegionPress: (id: string, label: string) => void;
};

const DEFAULT_FILL = '#CBD5E1';
const SELECTED_FILL = '#F4700A';
const STROKE = '#0B2E5C';

export default function SaTourismRegionsMap({ onRegionPress }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const handlePress = (id: string, label: string) => {
    setSelectedId(id);
    onRegionPress(id, label);
  };

  return (
    <Svg viewBox={SA_VIEWBOX} style={{ width: '100%', height: '100%' }}>
      {SA_TOURISM_REGIONS.map((region) => (
        <Path
          key={region.id}
          d={region.path}
          fill={selectedId === region.id ? SELECTED_FILL : DEFAULT_FILL}
          stroke={STROKE}
          strokeWidth={0.8}
          onPress={() => handlePress(region.id, region.label)}
        />
      ))}
    </Svg>
  );
}