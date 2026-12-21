import { useEffect, useRef } from 'react';

/**
 * Accessible native <dialog> confirmation modal following Modern Web Guidance:
 * - No redundant role="dialog" / aria-modal
 * - Uses showModal() + form method="dialog"
 * - Resets dialog.returnValue after close to prevent stale values
 * - Focuses safe cancel button by default on destructive actions
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
  children,
}) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    const dialog = ref.current;
    const val = dialog?.returnValue || '';
    if (dialog) dialog.returnValue = '';
    if (val === 'confirm') {
      onConfirm?.();
    } else {
      onCancel?.();
    }
  };

  const titleId = `dlg-title-${(title || 'confirm').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={handleClose}
      closedby="closerequest"
    >
      <div className="dialog-inner">
        <h1 id={titleId} style={{ fontSize: '1.2rem' }}>{title}</h1>
        {description && <p style={{ color: 'var(--ink-secondary)', fontSize: '0.94rem' }}>{description}</p>}
        {children}
        <form method="dialog" className="dialog-actions">
          <button
            type="submit"
            value="cancel"
            className="btn btn-soft"
            autoFocus={destructive}
          >
            {cancelLabel}
          </button>
          <button
            type="submit"
            value="confirm"
            className={`btn ${destructive ? 'btn-danger' : 'btn-primary'}`}
            autoFocus={!destructive}
          >
            {confirmLabel}
          </button>
        </form>
      </div>
    </dialog>
  );
}
