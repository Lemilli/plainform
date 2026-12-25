import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useBlocker, useParams } from "react-router";
import { ApiError, api } from "../api/client";
import type { FormDetail, FormDoc } from "../api/types";
import { Autosaver, type SaveStatus } from "../editor/autosave";
import { FormEditor } from "../editor/FormEditor";
import { FormFill } from "../form/FormFill";

export function EditorPage() {
  const { id = "" } = useParams();
  const form = useQuery({
    queryKey: ["form", id],
    queryFn: () => api.getForm(id),
    // The editor owns the draft once it is open. A background refetch must not replace it.
    staleTime: Infinity,
    gcTime: 0,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });

  if (form.error) {
    const missing = form.error instanceof ApiError && form.error.status === 404;
    return <p className="page-message">{missing ? "This form doesn't exist." : form.error.message}</p>;
  }
  if (!form.data) return null;
  return <Editor key={id} initial={form.data} onReload={() => window.location.reload()} />;
}

const STATUS: Record<SaveStatus, string> = {
  saved: "Saved",
  saving: "Saving…",
  error: "Couldn't save",
  conflict: "Not saved",
};

function Editor({ initial, onReload }: { initial: FormDetail; onReload: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(initial);
  // The document as it is on screen, which may be ahead of what is saved.
  const draft = useRef({ title: initial.title, doc: initial.draft_doc });
  const [preview, setPreview] = useState<{ title: string; doc: FormDoc; done: boolean } | null>(null);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saver] = useState(
    () =>
      new Autosaver({
        revision: initial.revision,
        save: (patch) => api.saveForm(initial.id, patch),
        isConflict: (error) => error instanceof ApiError && error.code === "stale_revision",
        onStatus: setStatus,
        onSaved: (result) => setForm((current) => ({ ...current, ...result })),
      }),
  );

  useEffect(() => saver.start(), [saver]);

  const publish = useMutation({
    mutationFn: async () => {
      setErrors({});
      await saver.flush();
      return api.publishForm(initial.id, saver.revision);
    },
    onSuccess: (published) => {
      setForm(published);
      void queryClient.invalidateQueries({ queryKey: ["forms"] });
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) return;
      if (error.code === "stale_revision") setStatus("conflict");
      setErrors(error.errors);
    },
  });

  // Leaving the page saves first. If that fails, the person decides.
  const blocker = useBlocker(() => saver.dirty);
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    saver.flush().then(
      () => {
        void queryClient.invalidateQueries({ queryKey: ["forms"] });
        blocker.proceed();
      },
      () => (window.confirm("Your last changes aren't saved. Leave anyway?") ? blocker.proceed() : blocker.reset()),
    );
  }, [blocker, saver, queryClient]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!saver.dirty) return;
      void saver.flush().catch(() => {});
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saver]);

  const isLive = form.status !== "draft";
  const upToDate = isLive && !form.has_unpublished_changes && status === "saved";

  return (
    <>
      {preview && (
        <>
          <header className="top-bar">
            <button type="button" className="button-quiet" autoFocus onClick={() => setPreview(null)}>
              Back to editor
            </button>
            <span className="save-status">Preview. Answers aren't saved.</span>
          </header>
          {preview.done ? (
            <main className="form-message">
              <h1>Thank you</h1>
              <p>This is what people see after they submit.</p>
            </main>
          ) : (
            <FormFill
              title={preview.title}
              doc={preview.doc}
              onSubmit={async () => setPreview({ ...preview, done: true })}
            />
          )}
        </>
      )}
      {/* Stays mounted under the preview, which keeps the cursor and the undo history. */}
      <div hidden={preview !== null}>
      <header className="top-bar">
        <Link to="/">My forms</Link>
        <span className="save-status" role="status" data-status={status}>
          {STATUS[status]}
        </span>
        {status === "error" && (
          <button type="button" className="button-quiet" onClick={() => void saver.flush().catch(() => {})}>
            Retry
          </button>
        )}
        <button
          type="button"
          className="button-quiet"
          onClick={() => {
            setPreview({ ...draft.current, done: false });
            window.scrollTo(0, 0);
          }}
        >
          Preview
        </button>
        {isLive && (
          <a className="button-quiet" href={`/f/${form.public_id}`} target="_blank" rel="noreferrer">
            Open form
          </a>
        )}
        <button
          type="button"
          className="button-primary"
          disabled={publish.isPending || upToDate || status === "conflict"}
          onClick={() => publish.mutate()}
        >
          {upToDate ? "Published" : isLive ? "Publish changes" : "Publish"}
        </button>
      </header>
      {status === "conflict" && (
        <div className="notice" role="alert">
          This form was changed in another tab. Reload to get the latest version. Your last edits here will be lost.
          <button type="button" className="button-quiet" onClick={onReload}>
            Reload
          </button>
        </div>
      )}
      {publish.error && status !== "conflict" && (
        <div className="notice" role="alert">
          {publish.error.message}
        </div>
      )}
      <FormEditor
        title={initial.title}
        doc={initial.draft_doc}
        errors={errors}
        onTitleChange={(title) => {
          draft.current.title = title;
          saver.change({ title });
        }}
        onDocChange={(doc) => {
          draft.current.doc = doc;
          saver.change({ draft_doc: doc });
        }}
      />
      </div>
    </>
  );
}
