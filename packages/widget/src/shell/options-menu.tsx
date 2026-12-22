import { Menu, MenuCheckboxItem, MenuContent, MenuItem, MenuItemIndicator, MenuTrigger } from "@ui-sdk/react/menu";
import { Check, Ellipsis, EyeOff } from "lucide-react";

export interface OptionsMenuProps {
  isOpen: boolean;
  setOpen: (isOpen: boolean) => void;
  side: "top" | "bottom";
  hasPins: boolean;
  togglePins: (hasPins: boolean) => void;
  hide: () => void;
}

export function OptionsMenu({ isOpen, setOpen, side, hasPins, togglePins, hide }: OptionsMenuProps) {
  return (
    <Menu open={isOpen} onOpenChange={setOpen} modal={false}>
      <MenuTrigger className="options" aria-label="Options">
        <Ellipsis aria-hidden />
      </MenuTrigger>
      <MenuContent className="menu" side={side} align="center" sideOffset={14} collisionPadding={8}>
        <MenuCheckboxItem
          value="pins"
          className="option"
          checked={hasPins}
          onCheckedChange={togglePins}
          closeOnSelect={false}
        >
          <span className="checkbox">
            <MenuItemIndicator className="indicator">
              <Check aria-hidden />
            </MenuItemIndicator>
          </span>
          Show pins on the page
        </MenuCheckboxItem>
        <MenuItem value="hide" className="option" onSelect={hide}>
          <EyeOff aria-hidden />
          <span>
            Hide for this session
            <small>It is back in a new tab</small>
          </span>
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
