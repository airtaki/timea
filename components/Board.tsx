import { trainName } from "@/lib/announce/languages/hu";
import type { DayResponse } from "@/lib/api";
import { formatTime } from "@/lib/clock/time";
import type { BoardRow } from "@/lib/sim/board";
import styles from "./Board.module.css";

const dateFormat = new Intl.DateTimeFormat("hu", {
  dateStyle: "full",
  timeZone: "UTC",
});

const capitalized = (text: string) =>
  text.charAt(0).toLocaleUpperCase("hu") + text.slice(1);

/** Everything out of the ordinary is said in words, not only by color. */
function statusOf(row: BoardRow): string[] {
  if (row.cancelled) return ["Nem közlekedik"];
  const delay = Math.round((row.expected - row.scheduled) / 60);
  return [
    ...(delay ? [`${delay} perc késés`] : []),
    ...(row.previousPlatform
      ? [`Vágányváltozás, ${row.previousPlatform}. helyett`]
      : []),
  ];
}

export function Board({
  day,
  now,
  rows,
  onPlay,
}: {
  day: DayResponse;
  now: number;
  rows: BoardRow[];
  onPlay: (trainId: string) => void;
}) {
  const seconds = String(now % 60).padStart(2, "0");
  return (
    <main className={styles.board}>
      <div className={styles.title}>
        <div>
          <h2>{day.station.name}</h2>
          <p>{dateFormat.format(new Date(`${day.date}T00:00:00Z`))}</p>
        </div>
        <p className={styles.clock}>
          {formatTime(now)}
          <span>:{seconds}</span>
        </p>
      </div>
      {rows.length === 0 ? (
        <p className={styles.empty}>
          {day.trains.length
            ? "Ma már nem jár több vonat."
            : "Ezen a napon nem jár vonat."}
        </p>
      ) : (
        <table>
          <thead>
            <tr>
              <th scope="col">Idő</th>
              <th scope="col">Úti cél</th>
              <th scope="col">Vonat</th>
              <th scope="col">Állapot</th>
              <th scope="col">Vágány</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} data-cancelled={row.cancelled}>
                <td className={styles.time}>
                  {formatTime(row.scheduled)}
                  {row.expected !== row.scheduled && !row.cancelled && (
                    <small>várható {formatTime(row.expected)}</small>
                  )}
                </td>
                <td className={styles.place}>
                  {/* The button covers the whole row. */}
                  <button
                    type="button"
                    title="Bemondás lejátszása"
                    disabled={!day.events.some((e) => e.trainId === row.id)}
                    onClick={() => onPlay(row.id)}
                  >
                    {row.terminates ? (
                      <>
                        {row.origin} <small>felől, végállomás</small>
                      </>
                    ) : (
                      row.destination
                    )}
                  </button>
                </td>
                <td className={styles.train}>
                  {capitalized(trainName(row.train).display)}
                </td>
                <td className={styles.status}>
                  {statusOf(row).map((status) => (
                    <span key={status}>{status}</span>
                  ))}
                </td>
                <td className={styles.platform}>
                  {!row.cancelled && (
                    <b data-changed={row.previousPlatform !== undefined}>
                      {row.platform}
                    </b>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
