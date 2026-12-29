import { CONFIG } from './config';
import { km } from './format';
import type { YearStats } from './stats';

export type PassengerId =
  | 'occasional'
  | 'night-owl'
  | 'peak-hour'
  | 'habit'
  | 'long-hauler'
  | 'weekend'
  | 'short-hopper'
  | 'easy-rider';

export interface PassengerType {
  id: PassengerId;
  name: string;
  tagline: string;
}

interface Rule {
  id: PassengerId;
  name: string;
  test: (s: YearStats) => boolean;
  tagline: (s: YearStats) => string;
}

const P = CONFIG.passenger;
const share = (n: number, s: YearStats) => (s.trips ? n / s.trips : 0);

/** First rule that matches wins. The last one always matches. Order matters: keep it fixed. */
export const RULES: Rule[] = [
  {
    id: 'occasional',
    name: 'The Occasional Passenger',
    test: (s) => s.trips < P.occasionalBelow,
    tagline: (s) => (s.trips === 1 ? 'One ride all year, and it counted.' : 'A few rides, each one for a reason.'),
  },
  {
    id: 'night-owl',
    name: 'The Night Owl',
    test: (s) => s.lateNights >= P.nightOwlMin && share(s.lateNights, s) >= P.nightOwlShare,
    tagline: () => 'When the city goes to bed, you call a car.',
  },
  {
    id: 'peak-hour',
    name: 'The Peak Hour Regular',
    test: (s) => share(s.peakTrips, s) >= P.peakShare,
    tagline: () => 'First in, last out, and on first-name terms with the traffic.',
  },
  {
    id: 'habit',
    name: 'The Creature of Habit',
    test: (s) => (s.places[0] ? share(s.places[0].count, s) >= P.habitShare : false),
    tagline: () => 'Same stop, again and again. Your drivers know the way.',
  },
  {
    id: 'long-hauler',
    name: 'The Long Hauler',
    test: (s) => s.avgKm >= P.longHaulKm,
    tagline: (s) => `Your average ride was ${km(s.avgKm)} km. You don’t do short trips.`,
  },
  {
    id: 'weekend',
    name: 'The Weekend Wanderer',
    test: (s) => share(s.weekendTrips, s) >= P.weekendShare,
    tagline: () => 'Weekdays are for getting by. Weekends are for the back seat.',
  },
  {
    id: 'short-hopper',
    name: 'The Short Hopper',
    test: (s) => s.avgKm > 0 && s.avgKm <= P.shortHopKm,
    tagline: (s) => `Your average ride was ${km(s.avgKm)} km. Why walk when you can ride?`,
  },
  {
    id: 'easy-rider',
    name: 'The Easy Rider',
    test: () => true,
    tagline: () => 'No fixed hours, no single favourite stop. You just ride.',
  },
];

export function passengerType(s: YearStats): PassengerType {
  const rule = RULES.find((r) => r.test(s))!;
  return { id: rule.id, name: rule.name, tagline: rule.tagline(s) };
}
