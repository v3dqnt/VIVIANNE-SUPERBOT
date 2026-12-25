const pad = (n: number) => String(n).padStart(2, '0');

export const clock = (at: number) => `${pad(new Date(at).getHours())}:${pad(new Date(at).getMinutes())}`;

export function day(at: number, now: number): string {
  const start = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  // Rounded, for the days that are 23 or 25 hours long.
  const days = Math.round((start(now) - start(at)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  const d = new Date(at);
  const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
  return `${d.getDate()} ${month}`;
}

/** `75000` as `1:15`. */
export const length = (ms: number) => `${Math.floor(ms / 60_000)}:${pad(Math.floor(ms / 1000) % 60)}`;
