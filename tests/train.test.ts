import { expect, test } from "vitest";
import { trainFrom } from "../lib/gtfs/train";

test.each([
  [["", "IC 562 TOKAJ", ""], { type: "intercity", name: "Tokaj" }],
  [["", "IC 9 KÉK HULLÁM"], { type: "intercity", name: "Kék Hullám" }],
  [["", "IC 911", undefined], { type: "intercity" }],
  [["", "Sz 359", ""], { type: "local" }],
  [["", "", "S80"], { type: "line", line: "S80" }],
  [["", "Sz 359", "S80"], { type: "line", line: "S80" }],
  [["", "Szerelvénymenet", ""], { type: "unknown" }],
  [[undefined, undefined], { type: "unknown" }],
])("%j → %j", (names, train) => expect(trainFrom(names)).toEqual(train));
