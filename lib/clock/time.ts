/** Seconds from the start of the service day → clock time; 90600 is 1:10. */
export function clockTime(seconds: number): { hour: number; minute: number } {
  const minutes = Math.floor(seconds / 60);
  return { hour: Math.floor(minutes / 60) % 24, minute: minutes % 60 };
}

/** The clock time in digits: "18:02", "8:05". */
export function formatTime(seconds: number): string {
  const { hour, minute } = clockTime(seconds);
  return `${hour}:${String(minute).padStart(2, "0")}`;
}
