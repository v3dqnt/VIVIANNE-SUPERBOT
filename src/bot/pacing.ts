/** When a bot may speak without being asked. Answers to the person are not paced. */

/** Unprompted messages in a day, unless the bot says otherwise. */
export const PER_DAY = 3;
/** Quiet from this minute of the person's day until `QUIET_TO`. */
export const QUIET_FROM = 22 * 60;
export const QUIET_TO = 8 * 60;

/** `Hold`: keep it, and ask again later. `Drop`: it was said already. */
export type Say = 'Now' | 'Hold' | 'Drop';

/** `minute` is the minute of the day where the person is. */
export function maySpeak(minute: number, saidToday: number, perDay: number, repeated: boolean): Say {
  if (repeated) return 'Drop';
  if (!(minute >= QUIET_TO && minute < QUIET_FROM) || saidToday >= perDay) return 'Hold';
  return 'Now';
}
