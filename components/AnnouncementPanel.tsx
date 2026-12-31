import type { Ref } from "react";
import { formatTime } from "@/lib/clock/time";
import { languageName } from "@/lib/player/browser-voice";
import type { PlayerState } from "@/lib/player/player";
import styles from "./AnnouncementPanel.module.css";

const LISTED = 5;

export function AnnouncementPanel({
  ref,
  state: { current, line, playing, log, sound, speed, notice },
  nextAt,
  onReplay,
}: {
  ref: Ref<HTMLElement>;
  state: PlayerState;
  nextAt?: number;
  onReplay: () => void;
}) {
  const shown = current?.lines[line];
  const hint =
    notice ??
    (sound && speed > 1 ? "Hang csak 1× sebességnél szól." : undefined);
  return (
    <section ref={ref} className={styles.panel} aria-label="Bemondás">
      <div className={styles.now}>
        <div className={styles.bar}>
          {current ? (
            <>
              <span>
                {playing ? "Bemondás" : "Legutóbbi bemondás"},{" "}
                {formatTime(current.at)}
              </span>
              <ol className={styles.languages} aria-label="Nyelvek">
                {current.lines.map(({ lang }, i) => (
                  <li key={lang} aria-current={playing && i === line}>
                    {languageName(lang)}
                  </li>
                ))}
              </ol>
              <button type="button" onClick={onReplay}>
                Újra
              </button>
            </>
          ) : (
            <span>Bemondás</span>
          )}
          {hint && (
            <p className={styles.hint} role="status">
              {hint}
            </p>
          )}
        </div>
        <p
          // A new element for every sentence, so that it fades in.
          key={`${current?.key}-${line}`}
          className={styles.caption}
          lang={shown?.lang}
        >
          {shown?.display ??
            (nextAt === undefined
              ? "Ma már nincs több bemondás."
              : `A következő bemondás ${formatTime(nextAt)}-kor lesz.`)}
        </p>
      </div>
      <div className={styles.log}>
        <h3>Korábbi bemondások</h3>
        {log.length === 0 ? (
          <p>Még nem volt bemondás.</p>
        ) : (
          <ol>
            {log.slice(0, LISTED).map(({ key, at, lines }) => (
              <li key={key}>
                <time>{formatTime(at)}</time>
                <span>{lines[0]?.display}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
