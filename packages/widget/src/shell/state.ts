import type { Status } from "../messages.js";
import type { Dock } from "./dock.js";

export interface ShellState {
  /** From the iframe. Null until it has loaded. */
  status: Status | null;
  /** The site opened the form, so people may be busy with something else on the page. */
  isBySite: boolean;
  /** How high the iframe has to be to show everything. */
  frameHeight: number;
  isListOpen: boolean;
  hasPins: boolean;
  dock: Dock;
}

export function createStore<T extends object>(initial: T) {
  const listeners = new Set<() => void>();
  let state = initial;
  return {
    get: () => state,
    set(change: Partial<T>) {
      state = { ...state, ...change };
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export type Store = ReturnType<typeof createStore<ShellState>>;
