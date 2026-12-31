import { memo } from "react";
import { jumpTarget } from "@/lib/announce/queue";
import type { DayResponse } from "@/lib/api";
import { formatTime } from "@/lib/clock/time";
import { SPEEDS } from "@/lib/clock/virtual";
import type { Player, PlayerState } from "@/lib/player/player";
import { scheduledTime } from "@/lib/sim/delays";
import styles from "./Timeline.module.css";

const HOUR = 3600;

const place = (time: number, end: number) => ({
  left: `${(time / end) * 100}%`,
});

/** The marks of the day. They never change, so they are drawn only once. */
const Marks = memo(function Marks({
  day,
  end,
}: {
  day: DayResponse;
  end: number;
}) {
  const hours = Array.from({ length: Math.floor(end / HOUR) + 1 }, (_, i) => i);
  return (
    <div className={styles.marks} aria-hidden>
      {hours.map((hour) => (
        <span key={hour} className={styles.hour} style={place(hour * HOUR, end)}>
          {hour % 24}
        </span>
      ))}
      {day.trains.map((train) => (
        <i
          key={train.id}
          className={styles.train}
          style={place(scheduledTime(train), end)}
        />
      ))}
      {/* All alike: their kind would give away what is going to happen. */}
      {day.events.map(({ id, announceAt }) => (
        <i key={id} className={styles.event} style={place(announceAt, end)} />
      ))}
    </div>
  );
});

export function Timeline({
  day,
  state: { now, end, speed, running },
  player,
}: {
  day: DayResponse;
  state: PlayerState;
  player: Player;
}) {
  const noMore = jumpTarget(day.events, now) === undefined;
  return (
    <section className={styles.timeline} aria-label="Időválasztó">
      <div className={styles.controls}>
        <button
          type="button"
          className={styles.play}
          disabled={now >= end}
          onClick={() => player.setRunning(!running)}
        >
          {running ? "Szünet" : "Lejátszás"}
        </button>
        <fieldset>
          <legend>Sebesség</legend>
          {SPEEDS.map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="speed"
                checked={value === speed}
                onChange={() => player.setSpeed(value)}
              />
              <span>{value}×</span>
            </label>
          ))}
        </fieldset>
        <button type="button" disabled={noMore} onClick={player.jump}>
          Ugrás a következő bemondásra
        </button>
        <p className={styles.legend} aria-hidden>
          <i className={styles.train} /> vonat
          <i className={styles.event} /> bemondás
        </p>
      </div>
      <div className={styles.strip}>
        <Marks day={day} end={end} />
        <input
          type="range"
          aria-label="Időpont"
          aria-valuetext={formatTime(now)}
          min={0}
          max={end}
          step={60}
          value={now}
          onChange={({ target }) => player.seek(Number(target.value))}
        />
      </div>
    </section>
  );
}
