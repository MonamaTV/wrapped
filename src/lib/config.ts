/** Every threshold the statistics depend on. Change them here only. */
export const CONFIG = {
  /** Trips outside these bounds still count as trips, but are left out of averages and records. */
  minDurationSec: 60,
  maxDurationSec: 4 * 60 * 60,
  minSpeedKmh: 3,
  maxSpeedKmh: 150,
  /** Waits (begin minus request) outside 0..max are left out of waiting totals. */
  maxWaitMin: 90,
  /** Slowest-ride record only considers rides at least this long, to skip parking-lot artefacts. */
  slowestMinKm: 1,

  /** Drop-offs within this radius are one place. */
  placeRadiusM: 200,
  /** A place needs this many drop-offs in the year to be a regular stop. */
  minPlaceVisits: 3,
  maxPlaces: 4,

  /** Below this many trips in a year, play the short card set. */
  shortSetBelow: 10,

  /** Local start hours, inclusive start, exclusive end. Weekdays only. */
  peakWindows: [
    [6, 9],
    [16, 19],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Late night: starts 22:00 to 03:59 local. */
  lateStartHour: 22,
  lateEndHour: 4,

  /** Hours card: the second peak must reach this share of the top hour to be named. */
  secondPeakRatio: 0.6,
  /** Hours card: the top hour must be this many times the mean hour to call it a peak. */
  peakOverMean: 1.8,

  passenger: {
    occasionalBelow: 10,
    nightOwlShare: 0.25,
    nightOwlMin: 5,
    peakShare: 0.4,
    habitShare: 0.35,
    longHaulKm: 15,
    weekendShare: 0.45,
    shortHopKm: 4,
  },

  /** Largest CSV we will decompress from a ZIP. Analytics files can be huge. */
  maxCsvBytes: 64 * 1024 * 1024,
} as const;

export type Config = typeof CONFIG;
