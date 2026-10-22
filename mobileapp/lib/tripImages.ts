import type { ImageSourcePropType } from 'react-native';
import tripImages from '@/data/tripImages.json';

const LOCAL_IMAGES: Record<string, ImageSourcePropType> = {
  'blue-mountains.jpg': require('@/assets/images/trips/blue-mountains.jpg'),
  'south-coast.jpg': require('@/assets/images/trips/south-coast.jpg'),
  'north-coast.jpg': require('@/assets/images/trips/north-coast.jpg'),
};

const DEFAULT_IMAGE: ImageSourcePropType = require('@/assets/images/hero.png');

type TripImageEntry = { cover?: string; points?: Record<string, string> };
const DATA = tripImages as Record<string, TripImageEntry>;

function toSource(value?: string): ImageSourcePropType | undefined {
  if (!value) return undefined;
  if (/^https?:\/\//i.test(value)) return { uri: value };
  return LOCAL_IMAGES[value];
}

// Thumbnail of a trip, by region id
export function tripCoverImage(regionId?: string): ImageSourcePropType {
  return toSource(regionId ? DATA[regionId]?.cover : undefined) ?? DEFAULT_IMAGE;
}

const normalise = (name: string) =>
  name.toLowerCase().replace(/[\u2018\u2019`]/g, "'").replace(/\s+/g, ' ').trim();

// Photo of one point of interest, by region id + point name
export function poiImage(regionId: string | undefined, poiName: string): ImageSourcePropType {
  const points = regionId ? DATA[regionId]?.points ?? {} : {};
  const key = Object.keys(points).find((k) => normalise(k) === normalise(poiName));
  return toSource(key ? points[key] : undefined) ?? tripCoverImage(regionId);
}