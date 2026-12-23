/** Time-of-day greeting in the restaurant's own time zone. */
export function greetingFor(date: Date, timeZone: string): string {
  let hour: number;
  try {
    hour = Number(
      new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone }).format(
        date,
      ),
    );
  } catch {
    hour = date.getUTCHours();
  }
  if (hour < 5) return "Good evening";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
