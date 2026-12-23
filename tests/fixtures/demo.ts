import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export const SPICE_ROUTE_ID = "a1000000-0000-4000-8000-000000000001";
export const COASTAL_CURRY_ID = "b1000000-0000-4000-8000-000000000001";
export const URBAN_KITCHEN_ID = "c1000000-0000-4000-8000-000000000001";

export const DEMO_ACCOUNTS = {
  urbanOwner: "owner@urbankitchen.example.com",
  urbanManager: "manager@urbankitchen.example.com",
  urbanCashier: "cashier@urbankitchen.example.com",
  urbanWaiter: "waiter@urbankitchen.example.com",
  urbanKitchen: "kitchen@urbankitchen.example.com",
  owner: "owner@spiceroute.example.com",
  manager: "manager@spiceroute.example.com",
  cashier: "cashier@spiceroute.example.com",
  waiter: "waiter@spiceroute.example.com",
  kitchen: "kitchen@spiceroute.example.com",
  coastalOwner: "owner@coastalcurry.example.com",
  onboarding: "qa.onboarding@dineflow.example.com",
  qaCashier: "qa.cashier@dineflow.example.com",
  qaKitchen: "qa.kitchen@dineflow.example.com",
} as const;

export type DemoAccount = keyof typeof DEMO_ACCOUNTS;

/** Accounts shared with reviewers; every other demo account uses the private password. */
export const REVIEWER_ACCOUNTS: readonly DemoAccount[] = [
  "urbanManager",
  "urbanCashier",
  "urbanWaiter",
  "urbanKitchen",
];

export function demoPassword(account: DemoAccount): string {
  const name = REVIEWER_ACCOUNTS.includes(account) ? "DEMO_PASSWORD" : "DEMO_PRIVATE_PASSWORD";
  const password = process.env[name];
  if (!password) {
    throw new Error(`${name} is not set. Add it to .env.local (see .env.example).`);
  }
  return password;
}
