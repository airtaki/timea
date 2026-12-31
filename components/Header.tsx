import type { DayResponse } from "@/lib/api";
import styles from "./Header.module.css";
import { StationSearch } from "./StationSearch";

export function Header({
  day,
  sound,
  onSound,
  onStation,
  onDate,
}: {
  day?: DayResponse;
  sound: boolean;
  /** Missing until there is something to hear. */
  onSound?: () => void;
  onStation: (id: string) => void;
  onDate: (date: string) => void;
}) {
  return (
    <header className={styles.header}>
      <div className={styles.brand}>
        <h1>TIMEA</h1>
        <p>Többnyelvű Információs és Menetrendi Asszisztens</p>
      </div>
      <div className={styles.labels}>
        <strong>Szimuláció</strong>
        {day?.source === "sample" && (
          <span>Mintamenetrend, kitalált időpontok</span>
        )}
      </div>
      <div className={styles.controls}>
        <StationSearch station={day?.station} onSelect={onStation} />
        <label className={styles.date}>
          <span>Dátum</span>
          <input
            type="date"
            // A new day brings a new value; until then the user may type.
            key={day?.date}
            defaultValue={day?.date}
            onChange={({ target }) => {
              if (target.value) onDate(target.value);
            }}
          />
        </label>
        <button
          type="button"
          className={styles.sound}
          data-on={sound}
          disabled={!onSound}
          onClick={onSound}
        >
          {sound ? "Hang kikapcsolása" : "Hang bekapcsolása"}
        </button>
      </div>
    </header>
  );
}
