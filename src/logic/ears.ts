/** Hears in the loudness of the microphone (in dB, 0 the loudest) when somebody has said something and stopped. */
export const LOUD_DB = 12;
const FLOOR = -50;
export const QUIET_MS = 1200;
export const LEAST_MS = 250;
export const LONGEST_MS = 60_000;

export function ears() {
  /** How loud the room is while nobody speaks. */
  let room = FLOOR;
  let last = 0;
  let spoken = 0;
  let quiet = 0;
  let from: number | null = null;
  return {
    /** `true` once they have said something and are done. */
    hear(db: number, at: number): boolean {
      from ??= at;
      const step = last ? Math.min(500, at - last) : 0;
      last = at;
      const loud = db > Math.max(FLOOR, room) + LOUD_DB;
      if (loud) {
        spoken += step;
        quiet = 0;
      } else {
        // Follows a room that gets louder slowly, and one that gets quieter at once.
        room = db < room ? Math.max(-90, db) : room + (db - room) * 0.05;
        quiet += step;
      }
      return spoken >= LEAST_MS && (quiet >= QUIET_MS || at - from >= LONGEST_MS);
    },
    spoke: () => spoken >= LEAST_MS,
  };
}
