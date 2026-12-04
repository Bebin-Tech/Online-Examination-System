import { useId, useRef, useState } from 'react';
import { AlertDialog, Dialog as DialogPrimitive } from 'radix-ui';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { Button } from './Primitives';
import { cn } from '../../lib/utils';
import { useToasts } from '../../store/toasts';

function useDialogFocus(onCloseAutoFocus) {
  const returnFocus = useRef(null);
  return {
    onOpenAutoFocus(event) {
      // Keep the opener across StrictMode effect replay; never capture a dialog's own close button.
      if (!event.target.contains(document.activeElement))
        returnFocus.current = document.activeElement;
    },
    onCloseAutoFocus(event) {
      onCloseAutoFocus?.(event);
      const target = returnFocus.current;
      if (
        !event.defaultPrevented &&
        target?.isConnected &&
        target !== document.body &&
        !target.disabled
      ) {
        event.preventDefault();
        target.focus({ preventScroll: true });
      }
    },
  };
}
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  trigger,
  footer,
  className,
  variant = 'dialog',
  side = 'right',
  onCloseAutoFocus,
}) {
  const descriptionId = useId();
  const focus = useDialogFocus(onCloseAutoFocus);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="cep ui-overlay" />
        <DialogPrimitive.Content
          {...focus}
          aria-describedby={description ? descriptionId : undefined}
          className={cn(
            'cep ui-dialog',
            `ui-${variant}`,
            variant === 'drawer' && `ui-drawer-${side}`,
            className,
          )}
        >
          <header className="ui-dialog-header">
            <div>
              <DialogPrimitive.Title className="ui-dialog-title">{title}</DialogPrimitive.Title>
              {description && (
                <DialogPrimitive.Description id={descriptionId} className="ui-description">
                  {description}
                </DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close dialog">
                <X size={20} />
              </Button>
            </DialogPrimitive.Close>
          </header>
          <div className="ui-dialog-body">{children}</div>
          {footer && <footer className="ui-dialog-footer">{footer}</footer>}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
export const Modal = Dialog;
export function Drawer(props) {
  return <Dialog variant="drawer" {...props} />;
}
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  onConfirm,
  destructive = false,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const focus = useDialogFocus();
  async function confirm() {
    setBusy(true);
    setError('');
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (failure) {
      setError(failure.message || 'The action could not be completed. Please retry.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!busy) {
          setError('');
          onOpenChange(next);
        }
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="cep ui-overlay" />
        <AlertDialog.Content className="cep ui-dialog ui-confirm" {...focus}>
          <AlertDialog.Title className="ui-dialog-title">{title}</AlertDialog.Title>
          <AlertDialog.Description className="ui-description">
            {description}
          </AlertDialog.Description>
          {error && (
            <p role="alert" className="ui-callout ui-tone-danger">
              {error}
            </p>
          )}
          <div className="ui-dialog-footer">
            <AlertDialog.Cancel asChild>
              <Button variant="secondary" disabled={busy}>
                Cancel
              </Button>
            </AlertDialog.Cancel>
            <Button variant={destructive ? 'danger' : 'primary'} loading={busy} onClick={confirm}>
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
export function Toast({ message, tone = 'success', onDismiss }) {
  const Icon =
    tone === 'error' || tone === 'danger' ? AlertCircle : tone === 'success' ? CheckCircle2 : Info;
  return (
    <div
      className={cn('ui-toast', `ui-tone-${tone === 'error' ? 'danger' : tone}`)}
      role={tone === 'error' || tone === 'danger' ? 'alert' : 'status'}
    >
      <Icon size={20} aria-hidden="true" />
      <p>{message}</p>
      <Button variant="ghost" size="icon" aria-label="Dismiss notification" onClick={onDismiss}>
        <X size={16} />
      </Button>
    </div>
  );
}
export function Toaster() {
  const items = useToasts((state) => state.items);
  const dismiss = useToasts((state) => state.dismiss);
  return (
    <div className="cep ui-toast-region" aria-label="Notifications">
      {items.map((item) => (
        <Toast key={item.id} {...item} onDismiss={() => dismiss(item.id)} />
      ))}
    </div>
  );
}
