import type { DayResponse } from "../api";
import type { Line, Voice } from "./player";

/** The preferred kind of each language, if there are several. */
const PREFERRED: Record<string, string> = { hu: "hu-HU", en: "en-GB" };

/** The voice list can arrive late, or never. */
const VOICES_TIMEOUT_MS = 2000;
/** After this the browser's own voice speaks instead. */
const AUDIO_TIMEOUT_MS = 15_000;
/** Audio kept for a repeat, in lines. */
const KEPT_LINES = 6;

const names = new Intl.DisplayNames("hu", { type: "language" });
/** "hu" → "magyar" */
export const languageName = (code: string) => names.of(code) ?? code;

export interface PageVoice extends Voice {
  source: DayResponse["voice"];
  /** Call it in a click: browsers refuse sound until then. */
  unlock(): void;
}

/** Settles when the signal aborts, whatever the promise does. */
function untilAborted<T>(
  promise: Promise<T>,
  signal: AbortSignal,
): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return resolve(undefined);
    signal.addEventListener("abort", () => resolve(undefined));
    promise.then(resolve, reject);
  });
}

function voiceFor(lang: string): SpeechSynthesisVoice | undefined {
  const tag = (voice: SpeechSynthesisVoice) => voice.lang.replace("_", "-");
  const voices = speechSynthesis
    .getVoices()
    .filter((voice) => tag(voice).toLowerCase().startsWith(lang));
  const preferred = voices.filter((voice) => tag(voice) === PREFERRED[lang]);
  const among = preferred.length ? preferred : voices;
  return among.find((voice) => voice.default) ?? among[0];
}

/** Waits for the voice list if it is still empty. */
async function voicesLoaded(): Promise<void> {
  if (speechSynthesis.getVoices().length) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, VOICES_TIMEOUT_MS);
    speechSynthesis.addEventListener(
      "voiceschanged",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

/** A moment of silence as a WAV file: playing it in a click unlocks audio. */
function silence(): string {
  const samples = 800;
  const view = new DataView(new ArrayBuffer(44 + samples));
  const text = (at: number, value: string) =>
    [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, "data");
  view.setUint32(40, samples, true);
  for (let i = 0; i < samples; i++) view.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([view], { type: "audio/wav" }));
}

/** ElevenLabs through the server if it is set up, else the browser's voice. */
export function createPageVoice(): PageVoice {
  // One element for everything: phones unlock audio element by element.
  const player = new Audio();
  const canSpeak = "speechSynthesis" in window;
  const audio = new Map<string, Promise<Blob>>();

  function fetchAudio({ station, date, eventId, lang, minutes }: Line) {
    const query = JSON.stringify({ station, date, eventId, lang, minutes });
    const known = audio.get(query);
    if (known) return known;
    const loading = (async () => {
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: query,
        signal: AbortSignal.timeout(AUDIO_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.blob();
    })();
    audio.set(query, loading);
    // A failed one is asked for again if it is needed again.
    loading.catch(() => audio.delete(query));
    for (const old of audio.keys()) {
      if (audio.size <= KEPT_LINES) break;
      audio.delete(old);
    }
    return loading;
  }

  async function playAudio(blob: Blob, signal: AbortSignal) {
    const url = URL.createObjectURL(blob);
    try {
      const ended = new Promise<void>((resolve, reject) => {
        player.onended = () => resolve();
        player.onerror = () => reject(new Error("The audio cannot be played."));
      });
      player.src = url;
      await untilAborted(Promise.all([player.play(), ended]), signal);
    } finally {
      player.pause();
      URL.revokeObjectURL(url);
    }
  }

  /** False if there is no voice for the language. */
  async function speakInBrowser(line: Line, signal: AbortSignal) {
    if (!canSpeak) return false;
    await untilAborted(voicesLoaded(), signal);
    const voice = voiceFor(line.lang);
    if (!voice || signal.aborted) return false;
    const utterance = new SpeechSynthesisUtterance(line.speech);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.95;
    const ended = new Promise<boolean>((resolve) => {
      // A muted browser ends it at once, without ever starting.
      let started = false;
      utterance.onstart = () => (started = true);
      utterance.onend = () => resolve(started);
      utterance.onerror = () => resolve(false);
      // Some browsers forget to say that they have finished.
      setTimeout(() => resolve(started), 5000 + line.speech.length * 150);
    });
    speechSynthesis.cancel();
    speechSynthesis.speak(utterance);
    const spoken = await untilAborted(ended, signal);
    if (signal.aborted) speechSynthesis.cancel();
    return spoken ?? false;
  }

  const voice: PageVoice = {
    source: "browser",
    unlock() {
      const url = silence();
      player.src = url;
      player
        .play()
        .catch(() => {})
        .finally(() => URL.revokeObjectURL(url));
      if (canSpeak) speechSynthesis.speak(new SpeechSynthesisUtterance(""));
    },
    prepare(line) {
      if (voice.source === "elevenlabs") fetchAudio(line).catch(() => {});
    },
    async speak(line, signal) {
      let notice: string | undefined;
      if (voice.source === "elevenlabs") {
        try {
          const blob = await untilAborted(fetchAudio(line), signal);
          if (blob) await playAudio(blob, signal);
          return { spoken: true };
        } catch {
          notice = "Az ElevenLabs hangja most nem elérhető, a böngészőé szól.";
        }
      }
      if (await speakInBrowser(line, signal)) return { spoken: true, notice };
      return {
        spoken: false,
        notice: `Ezen az eszközön nincs használható ${languageName(line.lang)} hang, ezért csak a felirat látszik.`,
      };
    },
  };
  return voice;
}
