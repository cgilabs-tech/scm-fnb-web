import { useRef, type ReactNode } from 'react';
import { Button } from 'react-aria-components/Button';
import {
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
} from 'react-aria-components/Menu';

export interface ActionPopoverItem {
  id: string;
  label: string;
  onAction: () => void;
  isDisabled?: boolean;
  tone?: 'default' | 'danger';
}

interface ActionPopoverProps {
  triggerLabel: string;
  menuLabel: string;
  items: readonly ActionPopoverItem[];
  note?: string;
  triggerContent?: ReactNode;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function ActionPopover({
  triggerLabel,
  menuLabel,
  items,
  note,
  triggerContent = <span aria-hidden="true">⋮</span>,
  isOpen,
  onOpenChange,
}: ActionPopoverProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const changeOpen = (open: boolean) => {
    onOpenChange?.(open);
    if (!open) queueMicrotask(() => trigger.current?.focus());
  };
  return <MenuTrigger isOpen={isOpen} onOpenChange={changeOpen}>
    <Button ref={trigger} type="button" className="row-actions-trigger" aria-label={triggerLabel}>{triggerContent}</Button>
    <Popover placement="bottom end" className="row-actions-menu">
      <Menu aria-label={menuLabel} aria-labelledby="" items={items}>
        {(item) => <MenuItem
          id={item.id}
          textValue={item.label}
          isDisabled={item.isDisabled}
          className={item.tone === 'danger' ? 'danger' : ''}
          onAction={() => {
            changeOpen(false);
            queueMicrotask(item.onAction);
          }}
        >{item.label}</MenuItem>}
      </Menu>
      {note && <span className="row-action-note">{note}</span>}
    </Popover>
  </MenuTrigger>;
}
