"use client";

import { useEffect, useRef, useState } from "react";
import type { DayResponse, StationsResponse } from "@/lib/api";
import { budapestTime } from "@/lib/clock/date";
import { createPageVoice, type PageVoice } from "@/lib/player/browser-voice";
import { createPlayer, type Player } from "@/lib/player/player";
import styles from "./App.module.css";
import { Header } from "./Header";
import { StationView } from "./StationView";

const FIRST_STATION = "Budapest-Keleti";

/** What the address bar holds too, so that a reload keeps it. */
interface Choice {
  station?: string;
  date?: string;
}

async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body;
}

async function firstStation(signal: AbortSignal): Promise<string> {
  for (const query of [FIRST_STATION, ""]) {
    const { stations } = await getJson<StationsResponse>(
      `/api/stations?${new URLSearchParams({ q: query })}`,
      signal,
    );
    if (stations[0]) return stations[0].id;
  }
  throw new Error("A menetrendben nincs egyetlen állomás sem.");
}

export function App() {
  const [choice, setChoice] = useState<Choice>();
  const [day, setDay] = useState<DayResponse>();
  const [player, setPlayer] = useState<Player>();
  const [error, setError] = useState<string>();
  const [sound, setSound] = useState(false);
  const voice = useRef<PageVoice>(undefined);
  /** Kept when another station or date is chosen. */
  const time = useRef<number>(undefined);
  const soundOn = useRef(false);

  useEffect(() => {
    const query = new URLSearchParams(location.search);
    setChoice({
      station: query.get("station") ?? undefined,
      date: query.get("date") ?? undefined,
    });
  }, []);

  useEffect(() => {
    if (!choice) return;
    const controller = new AbortController();
    const { signal } = controller;
    (async () => {
      const station = choice.station ?? (await firstStation(signal));
      const query = new URLSearchParams({ station });
      if (choice.date) query.set("date", choice.date);
      const loaded = await getJson<DayResponse>(`/api/day?${query}`, signal);
      setDay(loaded);
      setError(undefined);
      history.replaceState(null, "", choice.station ? `?${query}` : "/");
    })().catch((reason: unknown) => {
      if (signal.aborted) return;
      setError(
        reason instanceof Error && !(reason instanceof TypeError)
          ? reason.message
          : "A szerver nem érhető el.",
      );
    });
    return () => controller.abort();
  }, [choice]);

  useEffect(() => {
    if (!day) return;
    voice.current ??= createPageVoice();
    voice.current.source = day.voice;
    const created = createPlayer(day, {
      time: time.current ?? budapestTime(new Date()),
      sound: soundOn.current,
      voice: voice.current,
    });
    setPlayer(created);
    return () => {
      time.current = created.getState().now;
      created.dispose();
    };
  }, [day]);

  function toggleSound() {
    const on = !soundOn.current;
    soundOn.current = on;
    if (on) voice.current?.unlock();
    player?.setSound(on);
    setSound(on);
  }

  return (
    <div className={styles.app}>
      <Header
        day={day}
        sound={sound}
        onSound={player && toggleSound}
        onStation={(station) => setChoice({ station, date: day?.date })}
        onDate={(date) => setChoice({ station: day?.station.id, date })}
      />
      {error && (
        <p className={styles.message} role="alert">
          {error} Válassz állomást vagy dátumot a fenti mezőkben, vagy töltsd
          újra az oldalt.
        </p>
      )}
      {day && !day.covered && (
        <p className={styles.message} role="alert">
          A menetrend {day.validity.from} és {day.validity.to} között érvényes,
          a választott nap ({day.date}) ezen kívül esik.
        </p>
      )}
      {day && player ? (
        <StationView day={day} player={player} />
      ) : (
        !error && <p className={styles.loading}>A menetrend betöltése…</p>
      )}
    </div>
  );
}
