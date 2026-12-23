import { CURRENCIES, TIMEZONES } from "./schemas";

const CURRENCY_NAMES: Record<(typeof CURRENCIES)[number], string> = {
  INR: "Indian Rupee (₹)",
  USD: "US Dollar ($)",
  EUR: "Euro (€)",
  GBP: "British Pound (£)",
  AED: "UAE Dirham (AED)",
  SGD: "Singapore Dollar (S$)",
};

export const CURRENCY_OPTIONS = CURRENCIES.map((code) => ({
  value: code,
  label: `${code} · ${CURRENCY_NAMES[code]}`,
}));

export const TIMEZONE_OPTIONS = TIMEZONES.map((tz) => ({ value: tz, label: tz.replace("_", " ") }));
