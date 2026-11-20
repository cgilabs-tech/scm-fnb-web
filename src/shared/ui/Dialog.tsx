import { useEffect, useRef, type ReactNode } from 'react';
import {
  Dialog as AriaDialog,
  Heading,
  Modal,
  ModalOverlay,
} from 'react-aria-components/Modal';

interface DialogProps {
  title: string;
  children: ReactNode;
  onClose: () => void;
  eyebrow?: ReactNode;
  wide?: boolean;
  className?: string;
  role?: 'dialog' | 'alertdialog';
  closeLabel?: string;
  isDismissable?: boolean;
  isDismissDisabled?: boolean;
}

export function Dialog({
  title,
  children,
  onClose,
  eyebrow,
  wide = false,
  className = '',
  role = 'dialog',
  closeLabel = 'Tutup dialog',
  isDismissable = true,
  isDismissDisabled = false,
}: DialogProps) {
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
    className="dialog-backdrop"
  >
    <Modal className="shared-modal">
      <AriaDialog role={role} className={`dialog ${wide ? 'wide' : ''} ${className}`.trim()}>
        <div className="dialog-header">
          <div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<Heading slot="title">{title}</Heading></div>
          <button type="button" className="icon-button" aria-label={closeLabel} disabled={isDismissDisabled} onClick={close}>×</button>
        </div>
        {children}
      </AriaDialog>
    </Modal>
  </ModalOverlay>;
}
