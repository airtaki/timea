import { useEffect, useId, useState } from "react";
import type { StationsResponse } from "@/lib/api";
import type { Station } from "@/lib/gtfs/feed";
import styles from "./StationSearch.module.css";

const TYPING_PAUSE_MS = 150;

/** A text field with a list of stations: arrows and Enter work in it too. */
export function StationSearch({
  station,
  onSelect,
}: {
  station?: Station;
  onSelect: (id: string) => void;
}) {
  const id = useId();
  /** What is typed; undefined while the field is not being edited. */
  const [query, setQuery] = useState<string>();
  const [found, setFound] = useState<Station[]>();
  const [active, setActive] = useState(0);
  const open = query !== undefined && found !== undefined;

  useEffect(() => {
    if (query === undefined) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/stations?${new URLSearchParams({ q: query })}`,
          { signal: controller.signal },
        );
        if (!response.ok) return setFound([]);
        const { stations }: StationsResponse = await response.json();
        setFound(stations);
        setActive(0);
      } catch {
        if (!controller.signal.aborted) setFound([]);
      }
    }, TYPING_PAUSE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function close() {
    setQuery(undefined);
    setFound(undefined);
  }

  function select(chosen: Station | undefined) {
    if (!chosen) return;
    close();
    if (chosen.id !== station?.id) onSelect(chosen.id);
  }

  return (
    <div className={styles.search}>
      <label htmlFor={id}>Állomás</label>
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={
          open && found[active] ? `${id}-${active}` : undefined
        }
        autoComplete="off"
        spellCheck={false}
        placeholder="Állomás keresése"
        value={query ?? station?.name ?? ""}
        onFocus={() => setQuery("")}
        onBlur={close}
        onChange={({ target }) => setQuery(target.value)}
        onKeyDown={(event) => {
          const last = (found?.length ?? 0) - 1;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (query === undefined) setQuery("");
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive((i) => Math.min(last, Math.max(0, i + step)));
          } else if (event.key === "Enter") {
            select(found?.[active]);
          } else if (event.key === "Escape") {
            close();
          }
        }}
      />
      {open && (
        <ul id={`${id}-list`} role="listbox" aria-label="Állomások">
          {found.map((candidate, i) => (
            <li
              key={candidate.id}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              // Before the field loses the focus and closes the list.
              onPointerDown={(event) => event.preventDefault()}
              onClick={(event) => {
                select(candidate);
                event.currentTarget.ownerDocument
                  .getElementById(id)
                  ?.blur();
              }}
            >
              {candidate.name}
            </li>
          ))}
          {found.length === 0 && (
            <li className={styles.none}>Nincs ilyen állomás</li>
          )}
        </ul>
      )}
    </div>
  );
}
