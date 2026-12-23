// Which cancelled tickets this kitchen screen has acknowledged. Display-only state kept in
// localStorage so a dismissed card stays hidden after refreshes on the same device.
const KEY = "dineflow-kds-dismissed";
const MAX_KEYS = 200;
const listeners = new Set<() => void>();

function read(): string {
  try {
    return window.localStorage.getItem(KEY) ?? "[]";
  } catch (error) {
    console.error("Could not read dismissed kitchen tickets", error);
    return "[]";
  }
}

export function subscribeDismissed(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export const getDismissedSnapshot = read;
export const getDismissedServerSnapshot = () => "[]";

export function parseDismissed(raw: string): Set<string> {
  try {
    const value: unknown = JSON.parse(raw);
    return new Set(Array.isArray(value) ? value.filter((v) => typeof v === "string") : []);
  } catch (error) {
    console.error("Ignoring unreadable dismissed kitchen tickets", error);
    return new Set();
  }
}

export function dismissTickets(newKeys: string[]) {
  const keys = [...new Set([...parseDismissed(read()), ...newKeys])].slice(-MAX_KEYS);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(keys));
  } catch (error) {
    console.error("Could not save dismissed kitchen ticket", error);
  }
  listeners.forEach((listener) => listener());
}
