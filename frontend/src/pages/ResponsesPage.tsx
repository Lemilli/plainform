import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, Share, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { ApiError, api } from "../api/client";
import type { AnswerValue, ResponsesPage as Page } from "../api/types";
import { CopyLink } from "../ui/CopyLink";
import { ConfirmDialog } from "../ui/Dialog";
import { countResponses, formatDateTime, formatDay } from "../ui/format";
import { FormTopBar } from "../ui/FormTopBar";
import { Message } from "../ui/Message";
import { ShareDialog } from "../ui/ShareDialog";

const show = (value: AnswerValue | undefined) => {
  if (Array.isArray(value)) return value.join(", ");
  // Goes by the value, not the column: a question may have been another kind when it was answered.
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDay(value);
  return String(value ?? "");
};

export function ResponsesPage() {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  // Not the editor's key: the editor must always start from the latest draft.
  const formKey = ["form-info", id];
  const form = useQuery({ queryKey: formKey, queryFn: () => api.getForm(id) });
  const responses = useQuery({
    queryKey: ["responses", id, page],
    queryFn: () => api.listResponses(id, page),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });

  const error = form.error ?? responses.error;
  if (error) {
    const missing = error instanceof ApiError && error.status === 404;
    return (
      <Message title={missing ? "This form doesn't exist" : "The responses didn't load"}>
        <p>{missing ? "It may have been deleted." : error.message}</p>
        <Link className="btn" to="/">
          Go to my forms
        </Link>
      </Message>
    );
  }
  if (!form.data || !responses.data) return null;

  const { columns, items, total, page_size } = responses.data;
  const lastPage = Math.max(1, Math.ceil(total / page_size));
  const open = items.find((item) => item.id === openId);
  const isDraft = form.data.status === "draft";

  return (
    <>
      <FormTopBar id={id} title={form.data.title} responses={total} tab="responses">
        {!isDraft && (
          <button type="button" className="btn" onClick={() => setSharing(true)}>
            <Share className="icon" aria-hidden />
            <span className="btn__label">Share</span>
          </button>
        )}
      </FormTopBar>

      {total === 0 ? (
        <main className="app">
          <div className="empty">
            <h1 className="empty__title">No responses yet</h1>
            <p className="empty__text">
              {isDraft
                ? "Publish the form first. Then share its link to collect answers."
                : "Share the link. Answers appear here as soon as someone submits the form."}
            </p>
            {isDraft ? (
              <Link className="btn" to={`/forms/${id}/edit`}>
                Go to the editor
              </Link>
            ) : (
              <CopyLink publicId={form.data.public_id} />
            )}
          </div>
        </main>
      ) : (
        <main className="app app--wide">
          <div className="app__head">
            <h1 className="app__title app__title--small">{countResponses(total)}</h1>
            <a className="btn" href={api.csvUrl(id)} download>
              <Download className="icon" aria-hidden />
              Download CSV
            </a>
          </div>
          <div className="table-scroll">
            <table className="table table--responses" style={{ minWidth: 180 + columns.length * 190 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: 180 }}>
                    Submitted
                  </th>
                  {columns.map((column) => (
                    <th scope="col" key={column.question_id} className={column.removed ? "is-removed" : ""}>
                      {column.title}
                      {column.removed && (
                        <>
                          <br />
                          <span className="tag">Removed</span>
                        </>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} aria-selected={item.id === openId} onClick={() => setOpenId(item.id)}>
                    <th scope="row">
                      <button type="button" className="row-open">
                        {formatDateTime(item.submitted_at)}
                      </button>
                    </th>
                    {columns.map(({ question_id, removed }) => (
                      <td key={question_id} className={removed ? "is-removed" : ""}>
                        {question_id in item.answers ? show(item.answers[question_id]) : <NoAnswer />}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {lastPage > 1 && (
            <nav className="pager" aria-label="Pages">
              <p className="pager__text">
                Page {page} of {lastPage}
              </p>
              <button type="button" className="btn" disabled={page === 1} onClick={() => setPage(page - 1)}>
                <ChevronLeft className="icon" aria-hidden />
                Newer
              </button>
              <button type="button" className="btn" disabled={page >= lastPage} onClick={() => setPage(page + 1)}>
                Older
                <ChevronRight className="icon" aria-hidden />
              </button>
            </nav>
          )}
        </main>
      )}

      {open && (
        <ResponsePanel
          key={open.id}
          formId={id}
          columns={columns}
          response={open}
          onClose={() => setOpenId(null)}
          onDeleted={async () => {
            setOpenId(null);
            if (items.length === 1 && page > 1) setPage(page - 1);
            await queryClient.invalidateQueries({ queryKey: ["responses", id] });
          }}
        />
      )}
      {sharing && (
        <ShareDialog
          form={form.data}
          onChange={(updated) => queryClient.setQueryData(formKey, updated)}
          onClose={() => setSharing(false)}
        />
      )}
    </>
  );
}

const NoAnswer = () => <span className="no-answer">No answer</span>;

type PanelProps = {
  formId: string;
  columns: Page["columns"];
  response: Page["items"][number];
  onClose: () => void;
  onDeleted: () => Promise<void>;
};

function ResponsePanel({ formId, columns, response, onClose, onDeleted }: PanelProps) {
  const [confirming, setConfirming] = useState(false);
  const remove = useMutation({ mutationFn: () => api.deleteResponse(formId, response.id), onSuccess: onDeleted });

  useEffect(() => {
    if (confirming) return;
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [confirming, onClose]);

  return (
    <aside className="panel panel--fixed" aria-label="Response">
      <div className="panel__head">
        <div>
          <h2 className="panel__title">Response</h2>
          <p className="panel__meta">{formatDateTime(response.submitted_at)}</p>
        </div>
        <button type="button" className="icon-btn" aria-label="Close" autoFocus onClick={onClose}>
          <X className="icon" aria-hidden />
        </button>
      </div>
      <div className="panel__body">
        <dl className="answers">
          {columns.map(({ question_id, title, removed }) => (
            <div key={question_id}>
              <dt>
                {title}
                {removed && <span className="tag">Removed</span>}
              </dt>
              <dd className="answer">
                {question_id in response.answers ? show(response.answers[question_id]) : <NoAnswer />}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="panel__foot">
        <button type="button" className="btn btn--quiet-danger" onClick={() => setConfirming(true)}>
          <Trash2 className="icon" aria-hidden />
          Delete
        </button>
      </div>
      {confirming && (
        <ConfirmDialog
          title="Delete this response?"
          text="You can't undo this."
          action="Delete response"
          busy={remove.isPending}
          error={remove.error instanceof Error ? remove.error.message : undefined}
          onConfirm={() => remove.mutate()}
          onClose={() => setConfirming(false)}
        />
      )}
    </aside>
  );
}
