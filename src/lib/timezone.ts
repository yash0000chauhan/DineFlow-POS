/** Offset of `timeZone` from UTC at the given instant, in milliseconds. */
function offsetMs(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/** The instant at which the calendar day containing `now` starts in `timeZone`, shifted by `daysBack`. */
export function startOfDayInTimeZone(now: Date, timeZone: string, daysBack = 0): Date {
  const local = new Date(now.getTime() + offsetMs(now.getTime(), timeZone));
  const midnightGuess = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate() - daysBack,
  );
  return new Date(midnightGuess - offsetMs(midnightGuess, timeZone));
}
