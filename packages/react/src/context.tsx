import type { ThisoneController, ThisoneState } from "@appulse/thisone";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";

const ThisoneContext = createContext<ThisoneController | null>(null);

export interface RootProps {
  /** From `createThisone`. Create it once, outside of rendering. */
  controller: ThisoneController;
  children: ReactNode;
}

/** Gives the other parts access to `controller`, and keeps its comments up to date. */
export function Root({ controller, children }: RootProps) {
  useEffect(() => controller.connect(), [controller]);
  return <ThisoneContext value={controller}>{children}</ThisoneContext>;
}

export interface UseThisone
  extends ThisoneState,
    Pick<ThisoneController, "start" | "cancel" | "submit" | "refresh" | "review" | "reply" | "resolve"> {
  /**
   * The selection, for a popover to stay next to. Floating UI, Base UI and Radix take it as a virtual
   * element. For Ark UI and Chakra: `getAnchorRect: () => anchor.getBoundingClientRect()`.
   */
  anchor: { getBoundingClientRect(): DOMRect } | null;
}

export function useThisone(): UseThisone {
  const controller = useContext(ThisoneContext);
  if (!controller) throw new Error("Thisone parts must be inside <Thisone.Root>");
  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
  const { rect } = state;
  const anchor = useMemo(
    () =>
      rect && {
        getBoundingClientRect: () => new DOMRect(rect.x, rect.y, rect.width, rect.height),
      },
    [rect],
  );
  const { start, cancel, submit, refresh, review, reply, resolve } = controller;
  return { ...state, anchor, start, cancel, submit, refresh, review, reply, resolve };
}
