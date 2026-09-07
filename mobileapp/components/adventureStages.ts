// Shared data source for Adventure stages. For now only
// adventure-detail.tsx reads from this file.

export type RoutePoint = {
  id: string;    // 'A' | 'B' | 'C' | 'D' ...
  label: string; // display name of the stop (for the map later)
};

export type PointOfInterest = {
  id: string;
  title: string;
  subtitle: string;
  image: any;
  route: RoutePoint[]; // stops that make up this specific point-of-interest's trip
};

export type StageDetail = {
  id: number;
  regionTitle: string;      // top summary shown once, e.g. "Blue Mountains"
  regionSummary: string;
  regionDescription: string;
  regionMapImage: any;
  points: PointOfInterest[]; // multiple cards, each with its own image/title/Start
};

export const STAGE_DETAILS: Record<number, StageDetail> = {
  5: {
    // id: 5 = New South Wales, from the STAGES array on the main Adventure screen
    id: 5,
    regionTitle: 'Blue Mountains',
    regionSummary:
      'Katoomba, Leura, Wentworth Falls, Blackheath, Mt Victoria, Mt Wilson & Mt Tomah.',
    regionDescription:
      'A region of unique scenery and wilderness, small picturesque towns are surrounded by sandstone cliffs and deep valleys thick with rainforests.',
    regionMapImage: require('@/assets/images/hero.png'),
    points: [
      {
        id: 'blackheath-mt-victoria',
        title: 'Blackheath & Mt Victoria (Blue Mountains)',
        subtitle: 'Town of Blackheath, Village of Mt Victoria & spectacular lookouts',
        image: require('@/assets/images/hero.png'),
        route: [
          { id: 'A', label: 'Blackheath' },
          { id: 'B', label: 'Mt Victoria' },
        ],
      },
      {
        id: 'scenic-drive',
        title: 'Blue Mountains Scenic Drive',
        subtitle: 'Wentworth Falls, Leura, Katoomba',
        image: require('@/assets/images/hero.png'),
        route: [
          { id: 'A', label: 'Wentworth Falls' },
          { id: 'B', label: 'Leura' },
          { id: 'C', label: 'Katoomba' },
        ],
      },
      {
        id: 'northern-villages',
        title: 'Mt Wilson & Mt Tomah',
        subtitle: 'Historic gardens, cool-climate villages & rainforest walks',
        image: require('@/assets/images/hero.png'),
        route: [
          { id: 'A', label: 'Mt Wilson' },
          { id: 'B', label: 'Mt Tomah' },
        ],
      },
    ],
  },
};