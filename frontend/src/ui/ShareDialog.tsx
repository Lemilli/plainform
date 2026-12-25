import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { api } from "../api/client";
import type { FormDetail } from "../api/types";
import { CopyLink, publicUrl } from "./CopyLink";
import { Dialog } from "./Dialog";
import { ErrorText } from "./ErrorText";
import { QrCode } from "./QrCode";

type Props = {
  form: Pick<FormDetail, "id" | "title" | "public_id" | "status">;
  justPublished?: boolean;
  onChange: (form: FormDetail) => void;
  onClose: () => void;
};

export function ShareDialog({ form, justPublished, onChange, onClose }: Props) {
  const queryClient = useQueryClient();
  const isOpen = form.status === "published";
  const availability = useMutation({
    meta: { keepPage: true },
    mutationFn: () => api.setAvailability(form.id, !isOpen),
    onSuccess: (updated) => {
      onChange(updated);
      void queryClient.invalidateQueries({ queryKey: ["forms"] });
    },
  });

  return (
    <Dialog title={justPublished ? "Your form is published" : "Share your form"} onClose={onClose}>
      <p className="dialog__text">Anyone with this link can fill in the form. They don't need an account.</p>
      <CopyLink publicId={form.public_id} />
      <QrCode url={publicUrl(form.public_id)} fileName={form.title} />
      <div className="dialog__row">
        <div>
          <p className="dialog__row-title" id="accepting">
            Accept responses
          </p>
          <p className="hint">{isOpen ? "People can submit answers." : "People see that the form is closed."}</p>
        </div>
        <button
          type="button"
          role="switch"
          className="switch"
          aria-checked={isOpen}
          aria-labelledby="accepting"
          disabled={availability.isPending}
          onClick={() => availability.mutate()}
        >
          <span className="switch__track" />
        </button>
      </div>
      {availability.error && <ErrorText>{availability.error.message}</ErrorText>}
      <div className="dialog__actions">
        <a className="btn" href={`/f/${form.public_id}`} target="_blank" rel="noreferrer">
          <ExternalLink className="icon" aria-hidden />
          Open form
        </a>
      </div>
    </Dialog>
  );
}
