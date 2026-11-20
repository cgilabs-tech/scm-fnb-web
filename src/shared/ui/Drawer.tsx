import { useEffect, useRef, type ReactNode } from 'react';
import {
  Dialog as AriaDialog,
  Heading,
  Modal,
  ModalOverlay,
} from 'react-aria-components/Modal';

interface DrawerProps {
  title: string;
  children: ReactNode;
  onClose: () => void;
  eyebrow?: ReactNode;
  meta?: ReactNode;
  className?: string;
  closeLabel?: string;
  isDismissable?: boolean;
  isDismissDisabled?: boolean;
}

export function Drawer({
  title,
  children,
  onClose,
  eyebrow,
  meta,
  className = '',
  closeLabel = 'Tutup detail',
  isDismissable = true,
  isDismissDisabled = false,
}: DrawerProps) {
  const returnFocus = useRef(document.activeElement instanceof HTMLElement ? document.activeElement : null);
  useEffect(() => () => {
    const target = returnFocus.current;
    if (target?.isConnected) queueMicrotask(() => target.focus());
  }, []);
  const close = () => {
    if (isDismissDisabled) return;
    onClose();
    queueMicrotask(() => returnFocus.current?.focus());
  };
  return <ModalOverlay
    isOpen
    isDismissable={isDismissable && !isDismissDisabled}
    isKeyboardDismissDisabled={isDismissDisabled}
    onOpenChange={(open) => { if (!open) close(); }}
    className="detail-backdrop"
  >
    <Modal className="shared-drawer-modal">
      <AriaDialog className={`detail-drawer ${className}`.trim()}>
        <header>
          <div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<Heading slot="title">{title}</Heading>{meta}</div>
          <button type="button" className="icon-button" aria-label={closeLabel} disabled={isDismissDisabled} onClick={close}>×</button>
        </header>
        {children}
      </AriaDialog>
    </Modal>
  </ModalOverlay>;
}
