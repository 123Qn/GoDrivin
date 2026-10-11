// Source: https://github.com/magda-io/magda-regions (LGA_2023.ndjson).
// Map boundary data © Australian Bureau of Statistics,
// licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)

import TourismRegionsMap from '../Tourismregionsmap';
import { NSW_VIEWBOX, NSW_TOURISM_REGIONS } from '@/data/nswTourismRegions';

type Props = {
  onRegionPress: (regionId: string, label: string) => void;
};

export default function NswTourismRegionsMap({ onRegionPress }: Props) {
  return (
    <TourismRegionsMap
      viewBox={NSW_VIEWBOX}
      regions={NSW_TOURISM_REGIONS}
      onRegionPress={onRegionPress}
      initialSelectedId="blue-mountains"  // Added to fix issue of blue mountains tile not being yellow by default
      selectedFill="#FFBD00"
      defaultFill="#00A7BD"
      stroke="#fff"
      strokeWidth={1}
    />
  );
}