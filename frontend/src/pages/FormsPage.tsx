import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Ellipsis, Lock, LockOpen, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { api } from "../api/client";
import type { FormSummary } from "../api/types";
import { TemplatePicker, useStartForm } from "../templates/TemplatePicker";
import { publicUrl } from "../ui/CopyLink";
import { ConfirmDialog, Dialog } from "../ui/Dialog";
import { ErrorText } from "../ui/ErrorText";
import { countResponses, formatDate } from "../ui/format";
import { Loading } from "../ui/Message";
import { Popover } from "../ui/Popover";

const STATUS = { draft: "Draft", published: "Published", closed: "Closed" };

export function FormsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: ["me"], queryFn: api.me, staleTime: Infinity });
  const forms = useQuery({ queryKey: ["forms"], queryFn: api.listForms, staleTime: 0 });
  const [deleting, setDeleting] = useState<FormSummary | null>(null);
  const [choosing, setChoosing] = useState(false);
  const newForm = useStartForm();

  const remove = useMutation({
    mutationFn: (form: FormSummary) => api.deleteForm(form.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["forms"] });
      setDeleting(null);
    },
  });
  const logout = useMutation({
    mutationFn: api.logout,
    onSuccess: () => {
      queryClient.clear();
      navigate("/login");
    },
  });
  const error = forms.error ?? logout.error;
  const items = forms.data?.items;

  return (
    <>
      <header className="topbar topbar--app">
        <Link className="wordmark" to="/">
          Plainform
        </Link>
        <div className="topbar__side">
          <span className="topbar__account">{me.data?.user?.email}</span>
          <button type="button" className="btn btn--quiet" onClick={() => logout.mutate()}>
            Log out
          </button>
        </div>
      </header>
      <main className="app">
        <div className="app__head">
          <h1 className="app__title">My forms</h1>
          {Boolean(items?.length) && (
            <button type="button" className="btn btn--primary" onClick={() => setChoosing(true)}>
              <Plus className="icon" aria-hidden />
              New form
            </button>
          )}
        </div>
        {error && <ErrorText>{error.message}</ErrorText>}
        {forms.isPending && <Loading />}
        {items?.length === 0 && (
          <>
            <div className="empty">
              <h2 className="empty__title">Make your first form</h2>
              <p className="empty__text">
                Start with a blank page or a template. You can change everything, then publish it and send the link.
              </p>
            </div>
            <TemplatePicker {...newForm} />
          </>
        )}
        {Boolean(items?.length) && (
          <table className="table table--forms">
            <colgroup className="is-wide">
              <col />
              <col style={{ width: 130 }} />
              <col style={{ width: 150 }} />
              <col style={{ width: 180 }} />
              <col style={{ width: 64 }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">Form</th>
                <th scope="col">Status</th>
                <th scope="col" className="is-number">
                  Responses
                </th>
                <th scope="col" className="is-date">
                  Last edited
                </th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items!.map((form) => (
                <FormRow key={form.id} form={form} onDelete={() => setDeleting(form)} />
              ))}
            </tbody>
          </table>
        )}
      </main>
      {choosing && (
        <Dialog
          title="Start a new form"
          onClose={() => {
            if (newForm.starting) return;
            newForm.reset();
            setChoosing(false);
          }}
        >
          <TemplatePicker {...newForm} />
        </Dialog>
      )}
      {deleting && (
        <ConfirmDialog
          title={`Delete “${deleting.title || "Untitled"}”?`}
          text={
            deleting.response_count
              ? `This also deletes its ${countResponses(deleting.response_count)}. You can't undo this.`
              : "You can't undo this."
          }
          action="Delete form"
          busy={remove.isPending}
          error={remove.error?.message}
          onConfirm={() => remove.mutate(deleting)}
          onClose={() => {
            remove.reset();
            setDeleting(null);
          }}
        />
      )}
    </>
  );
}

function FormRow({ form, onDelete }: { form: FormSummary; onDelete: () => void }) {
  const queryClient = useQueryClient();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const isClosed = form.status === "closed";
  const availability = useMutation({
    mutationFn: () => api.setAvailability(form.id, isClosed),
    onSuccess: () => {
      setOpen(false);
      return queryClient.invalidateQueries({ queryKey: ["forms"] });
    },
  });
  const status = <span className={`status status--${form.status}`}>{STATUS[form.status]}</span>;
  const fresh = form.new_response_count > 0 && (
    <Link className="new-count" to={`/forms/${form.id}/responses`}>
      {form.new_response_count} new
    </Link>
  );
  const close = () => {
    setOpen(false);
    setCopied(false);
  };

  return (
    <tr>
      <th scope="row">
        <Link className="form-link" to={`/forms/${form.id}/edit`}>
          {form.title || "Untitled"}
        </Link>
        <div className="form-meta">
          {status}
          <span>{countResponses(form.response_count)}</span>
          {fresh}
          <span>{formatDate(form.updated_at)}</span>
        </div>
      </th>
      <td className="is-wide">{status}</td>
      <td className="is-wide is-number">
        {form.response_count ? (
          <>
            {fresh}{" "}
            <Link to={`/forms/${form.id}/responses`} aria-label={countResponses(form.response_count)}>
              {form.response_count}
            </Link>
          </>
        ) : (
          0
        )}
      </td>
      <td className="is-wide is-date">{formatDate(form.updated_at)}</td>
      <td>
        <button
          ref={button}
          type="button"
          className="icon-btn"
          aria-label={`Options for ${form.title || "Untitled"}`}
          aria-expanded={open}
          onClick={() => (open ? close() : setOpen(true))}
        >
          <Ellipsis className="icon" aria-hidden />
        </button>
        {open && button.current && (
          <Popover className="menu" anchor={button.current} placement="bottom-end" takeFocus onClose={close}>
            {form.status !== "draft" && (
              <>
                <button
                  type="button"
                  className="menu__item"
                  onClick={() => navigator.clipboard.writeText(publicUrl(form.public_id)).then(() => setCopied(true))}
                >
                  {copied ? <Check className="icon" aria-hidden /> : <Copy className="icon" aria-hidden />}
                  <span role="status">{copied ? "Copied" : "Copy link"}</span>
                </button>
                <button
                  type="button"
                  className="menu__item"
                  disabled={availability.isPending}
                  onClick={() => availability.mutate()}
                >
                  {isClosed ? <LockOpen className="icon" aria-hidden /> : <Lock className="icon" aria-hidden />}
                  {isClosed ? "Reopen form" : "Close form"}
                </button>
                {availability.error && <ErrorText>{availability.error.message}</ErrorText>}
                <div className="menu__line" />
              </>
            )}
            <button
              type="button"
              className="menu__item menu__item--danger"
              onClick={() => {
                close();
                onDelete();
              }}
            >
              <Trash2 className="icon" aria-hidden />
              Delete
            </button>
          </Popover>
        )}
      </td>
    </tr>
  );
}
