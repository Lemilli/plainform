import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { ErrorText } from "./ErrorText";

type Props = { title: string; onClose: () => void; children: ReactNode };

export function Dialog({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // The browser would pick the close button.
    dialog.querySelector<HTMLElement>("[data-first]")?.focus();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // The backdrop counts as the dialog itself.
      onMouseDown={(event) => {
        if (event.target !== event.currentTarget) return;
        const box = event.currentTarget.getBoundingClientRect();
        const inside =
          event.clientX >= box.left &&
          event.clientX <= box.right &&
          event.clientY >= box.top &&
          event.clientY <= box.bottom;
        if (!inside) onClose();
      }}
    >
      <h2 className="dialog__title" id={titleId}>
        {title}
      </h2>
      <button type="button" className="icon-btn dialog__close" aria-label="Close" onClick={onClose}>
        <X className="icon" aria-hidden />
      </button>
      {children}
    </dialog>
  );
}

type ConfirmProps = {
  title: string;
  text: string;
  action: string;
  error?: string;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

export function ConfirmDialog({ title, text, action, error, busy, onConfirm, onClose }: ConfirmProps) {
  return (
    <Dialog title={title} onClose={onClose}>
      <p className="dialog__text">{text}</p>
      {error && <ErrorText>{error}</ErrorText>}
      <div className="dialog__actions">
        <button type="button" className="btn" data-first onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn--danger" disabled={busy} onClick={onConfirm}>
          {action}
        </button>
      </div>
    </Dialog>
  );
}
