import type { StationEvent, Train } from "./events";

const at = (hour: number, minute: number) => (hour * 60 + minute) * 60;

const mecsek: Train = { type: "intercity", name: "Mecsek" };
const base = {
  trainId: "sample",
  train: mecsek,
  announceAt: at(17, 57),
  expiresAt: at(18, 2),
};

/** The moment every sample is announced at: five minutes to departure. */
export const sampleNow = at(17, 57);

/**
 * One event for every sentence, for the voice test and the language tests.
 * The names differ on purpose: the voice test is also about town names.
 */
export const samples: StationEvent[] = [
  {
    ...base,
    id: "departure",
    kind: "departure",
    destination: "Pécs",
    expected: at(18, 2),
    platform: "2",
  },
  {
    ...base,
    id: "arrival",
    kind: "arrival",
    destination: "Pécs",
    platform: "2",
  },
  {
    ...base,
    id: "terminating",
    kind: "terminating",
    origin: "Pécs",
    platform: "2",
  },
  {
    ...base,
    id: "delay",
    kind: "delay",
    destination: "Pécs",
    scheduled: at(18, 2),
    expected: at(18, 22),
  },
  {
    ...base,
    id: "platform-change",
    kind: "platformChange",
    destination: "Pécs",
    platform: "5",
    previousPlatform: "2",
  },
  {
    ...base,
    id: "cancelled",
    kind: "cancelled",
    destination: "Pécs",
    scheduled: at(18, 2),
    nextScheduled: at(19, 2),
  },
  {
    ...base,
    id: "delay-terminating",
    kind: "delay",
    train: { type: "line", line: "S80" },
    origin: "Székesfehérvár",
    scheduled: at(18, 2),
    expected: at(18, 22),
  },
  {
    ...base,
    id: "cancelled-terminating",
    kind: "cancelled",
    train: { type: "local" },
    origin: "Nyíregyháza",
    scheduled: at(18, 2),
  },
];
