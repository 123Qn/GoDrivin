// Source: https://github.com/magda-io/magda-regions (LGA_2023.ndjson).
// Map boundary data © Australian Bureau of Statistics,
// licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)

import TourismRegionsMap from '../Tourismregionsmap';
import { SA_VIEWBOX, SA_TOURISM_REGIONS } from '@/data/southAustraliaTourismRegions';

type Props = {
  onRegionPress: (regionId: string, label: string) => void;
};

export default function SaTourismRegionsMap({ onRegionPress }: Props) {
  return (
    <TourismRegionsMap
      viewBox={SA_VIEWBOX}
      regions={SA_TOURISM_REGIONS}
      onRegionPress={onRegionPress}
      selectedFill="#F4700A"
      defaultFill="#CBD5E1"
      stroke="#0B2E5C"
      strokeWidth={0.8}
    />
  );
}