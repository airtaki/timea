import { useRef, useSyncExternalStore } from "react";
import type { DayResponse } from "@/lib/api";
import type { Player } from "@/lib/player/player";
import { boardAt } from "@/lib/sim/board";
import { AnnouncementPanel } from "./AnnouncementPanel";
import { Board } from "./Board";
import { Timeline } from "./Timeline";

/** Everything that changes with the clock. */
export function StationView({
  day,
  player,
}: {
  day: DayResponse;
  player: Player;
}) {
  const state = useSyncExternalStore(
    player.subscribe,
    player.getState,
    player.getState,
  );
  const panel = useRef<HTMLElement>(null);
  const next = day.events.find(({ announceAt }) => announceAt > state.now);
  return (
    <>
      <Board
        day={day}
        now={state.now}
        rows={boardAt(day, state.now)}
        onPlay={(trainId) => {
          player.playTrain(trainId);
          // On a phone the caption may be scrolled out of sight.
          panel.current?.scrollIntoView({ block: "nearest" });
        }}
      />
      <AnnouncementPanel
        ref={panel}
        state={state}
        nextAt={next?.announceAt}
        onReplay={player.replay}
      />
      <Timeline day={day} state={state} player={player} />
    </>
  );
}
