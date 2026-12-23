"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import {
  addItem,
  type CartLine,
  type CartMenuItem,
  changeQuantity,
  type Draft,
  emptyDraft,
  removeLine,
  setLineNotes,
} from "@/features/pos/cart";

export const CART_STORAGE_KEY = "dineflow-pos-cart";

type CartState = {
  draft: Draft | null;
  /** Starts a fresh draft for this user and restaurant. */
  reset: (ownerKey: string, preset?: Partial<Draft>) => void;
  /** Keeps the saved draft only if it belongs to this user and restaurant. */
  claim: (ownerKey: string) => void;
  update: (patch: Partial<Omit<Draft, "ownerKey" | "lines">>) => void;
  setLines: (lines: CartLine[]) => void;
  add: (item: CartMenuItem) => void;
  change: (key: string, delta: number) => void;
  remove: (key: string) => void;
  note: (key: string, notes: string) => void;
};

/**
 * Unsent POS draft. Session storage keeps it per browser tab (shared terminals don't leak a
 * cart into the next session), and ownerKey ties it to one user and restaurant.
 */
export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      draft: null,
      reset: (ownerKey, preset) => set({ draft: emptyDraft(ownerKey, preset) }),
      claim: (ownerKey) => {
        const draft = get().draft;
        if (!draft || draft.ownerKey !== ownerKey) set({ draft: emptyDraft(ownerKey) });
      },
      update: (patch) => set((s) => (s.draft ? { draft: { ...s.draft, ...patch } } : s)),
      setLines: (lines) => set((s) => (s.draft ? { draft: { ...s.draft, lines } } : s)),
      add: (item) =>
        set((s) => (s.draft ? { draft: { ...s.draft, lines: addItem(s.draft.lines, item) } } : s)),
      change: (key, delta) =>
        set((s) =>
          s.draft ? { draft: { ...s.draft, lines: changeQuantity(s.draft.lines, key, delta) } } : s,
        ),
      remove: (key) =>
        set((s) =>
          s.draft ? { draft: { ...s.draft, lines: removeLine(s.draft.lines, key) } } : s,
        ),
      note: (key, notes) =>
        set((s) =>
          s.draft ? { draft: { ...s.draft, lines: setLineNotes(s.draft.lines, key, notes) } } : s,
        ),
    }),
    {
      name: CART_STORAGE_KEY,
      storage: createJSONStorage(() => sessionStorage),
      skipHydration: true,
      partialize: (s) => ({ draft: s.draft }),
    },
  ),
);

/** Removes any unsent cart; called on sign-out and when switching restaurants. */
export function clearCartStorage() {
  try {
    sessionStorage.removeItem(CART_STORAGE_KEY);
  } catch (error) {
    console.error("Could not clear the saved cart", error);
  }
  useCartStore.setState({ draft: null });
}
