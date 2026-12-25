import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, Share, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { ApiError, api } from "../api/client";
import type { AnswerValue, QuestionKind, ResponsesPage as Page, FormDetail } from "../api/types";
import { Summary } from "../summary/Summary";
import { type View, ViewSwitch } from "../summary/ViewSwitch";
import { answerText } from "../ui/answerText";
import { CopyLink } from "../ui/CopyLink";
import { ConfirmDialog } from "../ui/Dialog";
import { countResponses, formatDateTime } from "../ui/format";
import { FormTopBar } from "../ui/FormTopBar";
import { Loading, Message } from "../ui/Message";
import { ShareDialog } from "../ui/ShareDialog";

export function ResponsesPage() {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "summary" ? "summary" : "table";
  const tableLink = useRef<HTMLAnchorElement>(null);
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  // An open response belongs to the table.
  useEffect(() => setOpenId(null), [view]);
  // Not the editor's key: the editor must always start from the latest draft.
  const formKey = ["form-info", id];
  const form = useQuery({ queryKey: formKey, queryFn: () => api.getForm(id), staleTime: 0 });
  const responses = useQuery({
    queryKey: ["responses", id, page],
    queryFn: () => api.listResponses(id, page),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });

  // Opening the page counts as having seen what is there.
  const unseen = form.data?.new_response_count ?? 0;
  useEffect(() => {
    if (!unseen) return;
    api.markSeen(id).then(
      () => {
        // So that the next new response is noticed again, even if there is just one more.
        queryClient.setQueryData<FormDetail>(["form-info", id], (old) => old && { ...old, new_response_count: 0 });
        void queryClient.invalidateQueries({ queryKey: ["forms"] });
      },
      () => {}, // stays marked as new, which does no harm
    );
  }, [id, unseen, queryClient]);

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
  if (!form.data || !responses.data) return <Loading />;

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
            <div className="responses-head">
              <h1 className="app__title app__title--small">{countResponses(total)}</h1>
              <ViewSwitch view={view} tableLink={tableLink} />
            </div>
            <a className="btn" href={api.csvUrl(id)} download>
              <Download className="icon" aria-hidden />
              Download CSV
            </a>
          </div>
          {view === "summary" ? (
            <Summary
              formId={id}
              onShowTable={() => {
                setParams({});
                // The button that was clicked is about to disappear.
                tableLink.current?.focus();
              }}
            />
          ) : (
            <>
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
                        {columns.map(({ question_id, kind, removed }) => (
                          <td key={question_id} className={removed ? "is-removed" : ""}>
                            <Answer value={item.answers[question_id]} kind={kind} />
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
            </>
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

const Answer = ({ value, kind }: { value?: AnswerValue; kind: QuestionKind }) =>
  value === undefined ? <span className="no-answer">No answer</span> : answerText(value, kind);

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
          {columns.map(({ question_id, title, kind, removed }) => (
            <div key={question_id}>
              <dt>
                {title}
                {removed && <span className="tag">Removed</span>}
              </dt>
              <dd className="answer">
                <Answer value={response.answers[question_id]} kind={kind} />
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
