import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, CircleAlert, Eye, Info, LoaderCircle, Palette, RotateCw, Share } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useBlocker, useParams } from "react-router";
import { ApiError, api } from "../api/client";
import type { Design, FormDetail, FormDoc } from "../api/types";
import { DesignPanel } from "../design/DesignPanel";
import { designClass } from "../design/design";
import { Autosaver, type SaveStatus } from "../editor/autosave";
import { FormEditor } from "../editor/FormEditor";
import { isUploading } from "../editor/pictures";
import { questionsIn } from "../form/answers";
import { FormFill } from "../form/FormFill";
import { FormTopBar } from "../ui/FormTopBar";
import { Loading, Message } from "../ui/Message";
import { ShareDialog } from "../ui/ShareDialog";
import { Tip } from "../ui/Tip";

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
    return (
      <Message title={missing ? "This form doesn't exist" : "The form didn't load"}>
        <p>{missing ? "It may have been deleted." : form.error.message}</p>
        <Link className="btn" to="/">
          Go to my forms
        </Link>
      </Message>
    );
  }
  if (!form.data) return <Loading />;
  return <Editor key={id} initial={form.data} onReload={() => window.location.reload()} />;
}

function Editor({ initial, onReload }: { initial: FormDetail; onReload: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(initial);
  // The document as it is on screen, which may be ahead of what is saved.
  const draft = useRef({ title: initial.title, doc: initial.draft_doc });
  const [preview, setPreview] = useState<{ title: string; doc: FormDoc; done: boolean } | null>(null);
  const [title, setTitle] = useState(initial.title);
  const [design, setDesign] = useState(initial.design);
  const [designing, setDesigning] = useState(false);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [refusal, setRefusal] = useState<ApiError | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [canPublish, setCanPublish] = useState(() => questionsIn(initial.draft_doc.content).length > 0);
  const [sharing, setSharing] = useState<"published" | "opened" | null>(null);
  const [saver] = useState(
    () =>
      new Autosaver({
        revision: initial.revision,
        save: (patch) => api.saveForm(initial.id, patch),
        isConflict: (error) => error instanceof ApiError && error.code === "stale_revision",
        isLost: (error) => !(error instanceof ApiError) || error.status === 0 || error.status >= 500,
        onStatus: (next, error) => {
          setStatus(next);
          // Trying again helps with a lost connection, but not when the server refused the form.
          const refused = error instanceof ApiError && error.status >= 400 && error.status < 500;
          setRefusal(refused ? error : null);
        },
        onSaved: (result) => setForm((current) => ({ ...current, ...result })),
      }),
  );

  useEffect(() => saver.start(), [saver]);

  const publish = useMutation({
    meta: { keepPage: true },
    mutationFn: async () => {
      setErrors({});
      await saver.flush();
      return api.publishForm(initial.id, saver.revision);
    },
    onSuccess: (published) => {
      if (form.status === "draft") setSharing("published");
      setForm(published);
      void queryClient.invalidateQueries({ queryKey: ["forms"] });
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) return;
      if (error.code === "stale_revision") setStatus("conflict");
      setErrors(error.errors);
    },
  });

  // Phones often close a page without warning. Being hidden is the last sure sign.
  useEffect(() => {
    const saveNow = () => document.hidden && void saver.flush().catch(() => {});
    document.addEventListener("visibilitychange", saveNow);
    return () => document.removeEventListener("visibilitychange", saveNow);
  }, [saver]);

  // Once saving works again, "can't reach the server" from a failed publish is out of date.
  const { error: publishError, reset: resetPublish } = publish;
  useEffect(() => {
    if (status === "saved" && publishError instanceof ApiError && publishError.status === 0) resetPublish();
    // Runs only when the status changes, not when publishing itself has just failed.
  }, [status]);

  // Leaving the page saves first. If that fails, the person decides.
  const blocker = useBlocker(() => saver.dirty || isUploading());
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (isUploading() && !window.confirm("A picture is still being added. Leave without it?")) return blocker.reset();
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
      if (!saver.dirty && !isUploading()) return;
      void saver.flush().catch(() => {});
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saver]);

  const problems = Object.keys(errors).length;
  const latestDesign = useRef(initial.design);
  const changeDesign = (change: Partial<Design>) => {
    latestDesign.current = { ...latestDesign.current, ...change };
    setDesign(latestDesign.current);
    saver.change({ design: latestDesign.current });
  };

  const onDocChange = (doc: FormDoc) => {
    const before = new Map(questions(draft.current.doc));
    draft.current.doc = doc;
    saver.change({ draft_doc: doc });
    const now = questions(doc);
    // A problem with a text or picture has no question to follow, so any edit clears it.
    if (publish.error instanceof ApiError && publish.error.code === "invalid_form" && !problems) publish.reset();
    setCanPublish(now.length > 0);
    // A problem goes away once its question is edited or removed. Publishing checks again.
    setErrors((old) => {
      const same = new Set(now.filter(([id, json]) => before.get(id) === json).map(([id]) => id));
      const left = Object.entries(old).filter(([id]) => same.has(id));
      return left.length === Object.keys(old).length ? old : Object.fromEntries(left);
    });
  };

  const showProblem = () => {
    const first = questionsIn(draft.current.doc.content).find(({ id }) => errors[id]);
    if (!first) return document.querySelector(".is-broken")?.scrollIntoView({ block: "center", behavior: "smooth" });
    document.querySelector(`[data-question-id="${first.id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  const isLive = form.status !== "draft";
  const upToDate = isLive && !form.has_unpublished_changes && status === "saved";
  const whyNotPublish = !canPublish
    ? "Add a question first."
    : status === "conflict"
      ? "Reload the form first."
      : upToDate
        ? "Everything is published. People see the latest version."
        : null;

  return (
    <>
      {preview && (
        <>
          <div className="notice notice--bar topbar--sticky">
            <p className="notice__text">Preview. Answers aren't saved.</p>
            <button type="button" className="btn" autoFocus onClick={() => setPreview(null)}>
              <ArrowLeft className="icon" aria-hidden />
              Back to editor
            </button>
          </div>
          {preview.done ? (
            <div className={`fill ${designClass(design)}`}>
              <Message form={preview.title} title="Thank you" announce>
                <p>Your answers have been sent.</p>
              </Message>
            </div>
          ) : (
            <main className={`fill is-preview ${designClass(design)}`}>
              <FormFill
                title={preview.title}
                doc={preview.doc}
                design={design}
                onSubmit={async () => {
                  setPreview({ ...preview, done: true });
                  window.scrollTo(0, 0);
                }}
              />
            </main>
          )}
        </>
      )}

      {/* Stays mounted under the preview, which keeps the undo history. */}
      <div className="fill" hidden={preview !== null}>
        <FormTopBar
          id={form.id}
          title={title}
          responses={form.response_count}
          fresh={form.new_response_count}
          tab="edit"
        >
          <SaveState status={status} onRetry={() => void saver.flush().catch(() => {})} />
          <button
            type="button"
            className="btn btn--quiet"
            aria-expanded={designing}
            onClick={() => setDesigning(!designing)}
          >
            <Palette className="icon" aria-hidden />
            <span className="btn__label">Design</span>
          </button>
          <button
            type="button"
            className="btn btn--quiet"
            onClick={() => {
              setPreview({ ...draft.current, done: false });
              window.scrollTo(0, 0);
            }}
          >
            <Eye className="icon" aria-hidden />
            <span className="btn__label">Preview</span>
          </button>
          {/* Not `disabled`: the reason must also reach keyboards and touchscreens. */}
          <Tip text={isLive ? null : "You can share this form once it's published."}>
            {(tip) => (
              <button
                type="button"
                className="btn"
                aria-disabled={!isLive}
                aria-describedby={tip}
                onClick={() => isLive && setSharing("opened")}
              >
                <Share className="icon" aria-hidden />
                <span className="btn__label">Share</span>
              </button>
            )}
          </Tip>
          <Tip text={whyNotPublish}>
            {(tip) => (
              <button
                type="button"
                className="btn btn--primary"
                aria-disabled={whyNotPublish !== null}
                aria-describedby={tip}
                disabled={publish.isPending}
                aria-busy={publish.isPending}
                onClick={() => whyNotPublish === null && publish.mutate()}
              >
                {upToDate ? "Published" : isLive ? "Publish changes" : "Publish"}
              </button>
            )}
          </Tip>
        </FormTopBar>

        {status === "conflict" && (
          <div className="notice notice--bar" role="alert">
            <Info className="icon" aria-hidden />
            <p className="notice__text">
              This form was changed in another tab. Reload to get the latest version before you edit.
            </p>
            <button type="button" className="btn" onClick={onReload}>
              <RotateCw className="icon" aria-hidden />
              Reload
            </button>
          </div>
        )}
        {refusal && (
          <div className="notice notice--bar notice--error" role="alert">
            <CircleAlert className="icon" aria-hidden />
            <p className="notice__text">
              Your last changes aren't saved.{" "}
              {refusal.code === "not_authenticated"
                ? "You were logged out. Log in, then come back and retry."
                : refusal.message}
            </p>
            {refusal.code === "not_authenticated" && (
              // In a new tab, because leaving this page would lose the changes.
              <a className="btn" href="/login" target="_blank" rel="noreferrer">
                Log in
              </a>
            )}
          </div>
        )}
        {publish.error && !refusal && status !== "conflict" && (problems > 0 || !isInvalidForm(publish.error)) && (
          <div className="notice notice--bar notice--error" role="alert">
            <CircleAlert className="icon" aria-hidden />
            <p className="notice__text">
              {problems > 0
                ? `We couldn't publish your form. Fix ${problems} ${problems === 1 ? "problem" : "problems"}, then publish again.`
                : publish.error.message}
            </p>
            {publish.error instanceof ApiError && publish.error.code === "invalid_form" && canPublish && (
              <button type="button" className="btn" onClick={showProblem}>
                Show problem
              </button>
            )}
          </div>
        )}

        <FormEditor
          title={initial.title}
          doc={initial.draft_doc}
          design={design}
          errors={errors}
          onTitleChange={(next) => {
            draft.current.title = next;
            setTitle(next);
            saver.change({ title: next });
          }}
          onDocChange={onDocChange}
        />
      </div>

      {designing && !preview && (
        <DesignPanel design={design} onChange={changeDesign} onClose={() => setDesigning(false)} />
      )}
      {sharing && (
        <ShareDialog
          form={form}
          justPublished={sharing === "published"}
          // The draft may have moved on, so only the availability is taken over.
          onChange={({ status }) => setForm((current) => ({ ...current, status }))}
          onClose={() => setSharing(null)}
        />
      )}
    </>
  );
}

const isInvalidForm = (error: Error) =>
  error instanceof ApiError && error.code === "invalid_form" && Object.keys(error.errors).length > 0;

const questions = (doc: FormDoc): [string, string][] =>
  doc.content.flatMap((block) => (block.type === "question" ? [[block.attrs.id, JSON.stringify(block)]] : []));

function SaveState({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  if (status === "conflict") return null;
  if (status === "error") {
    return (
      <span className="save save--failed" role="status">
        <CircleAlert className="icon icon--small" aria-hidden />
        <span className="btn__label btn__label--wide">Couldn't save</span>
        <button type="button" className="text-btn" onClick={onRetry}>
          Retry
        </button>
      </span>
    );
  }
  return (
    <span className="save" role="status">
      {status === "saving" ? (
        <LoaderCircle className="icon icon--small icon--spin" aria-hidden />
      ) : (
        <Check className="icon icon--small" aria-hidden />
      )}
      {status === "saving" ? "Saving" : "Saved"}
    </span>
  );
}
