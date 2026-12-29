import { km as fmtKm } from './format';

/** Approximate road distances, in km. Labelled "about" wherever shown. */
export const ROUTES = [
  { from: 'Joburg', to: 'OR Tambo', km: 25 },
  { from: 'Joburg', to: 'Pretoria', km: 60 },
  { from: 'Joburg', to: 'Rustenburg', km: 115 },
  { from: 'Joburg', to: 'Polokwane', km: 320 },
  { from: 'Joburg', to: 'Bloemfontein', km: 400 },
  { from: 'Joburg', to: 'Durban', km: 570 },
  { from: 'Joburg', to: 'Gqeberha', km: 1050 },
  { from: 'Joburg', to: 'Cape Town', km: 1400 },
] as const;

export type Route = (typeof ROUTES)[number];

export interface Comparison {
  route: Route;
  /** Distance travelled as a multiple of one leg of the route. */
  legs: number;
  /** Text after "That’s ...". */
  sentence: string;
  /** Two short lines next to the marker on the route drawing. */
  marker: [string, string];
  /** Full round trips beyond the first, for the "×N" label on long distances. */
  laps: number;
  /** For the drawing: share of one there-and-back (0..1) to fill. */
  fill: number;
  alt: string;
}

const FRACTIONS: Array<[number, string]> = [
  [0.2, 'a fifth of the way'],
  [0.25, 'a quarter of the way'],
  [0.33, 'a third of the way'],
  [0.5, 'half the way'],
];

export function compareDistance(total: number): Comparison {
  // Biggest route the person covered at least 60% of one way, but not more than 2.2 legs.
  const fits = [...ROUTES].reverse().find((r) => total / r.km >= 0.6 && total / r.km < 2.2);
  const longest: Route = ROUTES[ROUTES.length - 1]!;
  const route: Route = fits ?? (total >= longest.km ? longest : ROUTES[0]!);
  const legs = total / route.km;
  const { from, to } = route;
  const leg = route.km;
  const roundTrip = 2 * leg;

  let sentence: string;
  let marker: [string, string];
  let laps = 0;
  let fill: number;

  if (legs < 0.6) {
    const f = [...FRACTIONS].reverse().find(([v]) => legs >= v * 0.85);
    sentence = f ? `about ${f[1]} from ${from} to ${to}.` : `not quite ${from} to ${to} yet, but it all adds up.`;
    marker = ['You got', `${fmtKm(total)} km in`];
    fill = legs / 2;
  } else if (legs < 0.9) {
    sentence = `most of the way from ${from} to ${to}.`;
    marker = ['Just', `${fmtKm(leg - total)} km short`];
    fill = legs / 2;
  } else if (legs < 1.1) {
    sentence = `about ${from} to ${to}.`;
    marker = ['You made', 'it there'];
    fill = Math.min(legs, 1) / 2;
  } else if (legs < 1.5) {
    sentence = `${from} to ${to}, and a bit of the way back.`;
    marker = ['You ran out', `${fmtKm(roundTrip - total)} km out`];
    fill = legs / 2;
  } else if (legs < 1.9) {
    sentence = `${from} to ${to}, and most of the way home.`;
    marker = ['You ran out', `${fmtKm(roundTrip - total)} km out`];
    fill = legs / 2;
  } else if (legs < 2.2) {
    sentence = `${from} to ${to} and back.`;
    marker = ['Home', 'again'];
    fill = 1;
  } else if (total < roundTrip * 1.5) {
    sentence = `${from} to ${to} and back, with ${fmtKm(total - roundTrip)} km to spare.`;
    marker = ['Home, and', 'then some'];
    fill = 1;
  } else {
    laps = Math.round(total / roundTrip);
    const times = laps === 2 ? 'twice' : `${laps} times`;
    sentence = `${from} to ${to} and back ${times}.`;
    marker = [`${laps} times`, 'there and back'];
    fill = 1;
  }

  const alt =
    `Route from ${from} to ${to}, about ${fmtKm(leg)} km each way. ` +
    (laps ? `Your distance would go there and back about ${laps} times.` : `Your ${fmtKm(total)} km would fill ${Math.round(fill * 100)}% of a return trip.`);

  return { route, legs, sentence: 'That’s ' + sentence, marker, laps, fill, alt };
}
