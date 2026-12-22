import { IGNORE_ATTRIBUTE } from "@appulse/thisone";
import { Popover, PopoverContent } from "@ui-sdk/react/popover";
import type { ComponentProps } from "react";
import { useThisone } from "./context.js";

/**
 * Shows its content next to the selection while someone writes. Put a `Composer` in it. With
 * another library's popover, use the `anchor` of `useThisone` instead.
 */
export function ThisonePopover(props: ComponentProps<typeof PopoverContent>) {
  const { phase, anchor, cancel } = useThisone();
  const isOpen = phase === "composing" || phase === "sending";
  return (
    // A click next to it should not throw away what someone wrote.
    <Popover
      open={isOpen}
      dismissible={false}
      onDismissAttempt={({ reason }) => reason === "escape-key" && cancel()}
    >
      <PopoverContent anchor={anchor} align="start" {...{ [IGNORE_ATTRIBUTE]: "" }} {...props} />
    </Popover>
  );
}
