import { useMutation } from "@tanstack/react-query";
import { LoaderCircle, Plus, Star } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { api } from "../api/client";
import type { QuestionKind } from "../api/types";
import { ErrorText } from "../ui/ErrorText";
import { buildForm, type Template } from "./build";
import { TEMPLATES } from "./templates";
import "./templates.css";

/** Creates a form, blank or from a template, and opens it in the editor. */
export function useStartForm() {
  const navigate = useNavigate();
  const [starting, setStarting] = useState<string | null>(null);
  // Locks at once, unlike state, and stays locked until the editor opens: one click, one form.
  const locked = useRef(false);
  const create = useMutation({
    mutationFn: (template?: Template) => api.createForm(template && buildForm(template)),
    onSuccess: (form) => navigate(`/forms/${form.id}/edit`),
    onError: () => {
      locked.current = false;
      setStarting(null);
    },
  });
  return {
    starting,
    error: create.error,
    reset: create.reset,
    start: (template?: Template) => {
      if (locked.current) return;
      locked.current = true;
      setStarting(template?.id ?? "blank");
      create.mutate(template);
    },
  };
}

type Props = Pick<ReturnType<typeof useStartForm>, "starting" | "error" | "start">;

export function TemplatePicker({ starting, error, start }: Props) {
  const card = (id: string, name: string, description: string, preview: ReactNode, template?: Template) => (
    <li key={id}>
      {/* Not `disabled`, which would drop the keyboard focus. */}
      <button type="button" className="template" aria-disabled={starting !== null} onClick={() => start(template)}>
        {preview}
        <span className="template__text">
          <span className="template__name">
            {name}
            {starting === id && <LoaderCircle className="icon icon--small icon--spin" aria-hidden />}
          </span>
          <span className="template__description">{description}</span>
        </span>
      </button>
    </li>
  );

  return (
    <div className="templates">
      <p className="visually-hidden" role="status">
        {starting && "Creating your form…"}
      </p>
      {error && <ErrorText>{error.message}</ErrorText>}
      <ul className="templates__grid" role="list" aria-label="Ways to start">
        {card(
          "blank",
          "Blank form",
          "Start from an empty page.",
          <span className="template__preview template__preview--blank" aria-hidden>
            <Plus className="icon" />
          </span>,
        )}
        {TEMPLATES.map((template) =>
          card(template.id, template.name, template.description, <Preview template={template} />, template),
        )}
      </ul>
    </div>
  );
}

function Preview({ template: { design, preview } }: { template: Template }) {
  return (
    <span className={`template__preview accent-${design.accent} background-${design.background}`} aria-hidden>
      {design.layout === "steps" ? <span className="sketch__progress" /> : <span className="sketch__title" />}
      {preview.map((kind) => (
        <span className="sketch__question" key={kind}>
          <span className="sketch__line" />
          <SketchAnswer kind={kind} />
        </span>
      ))}
      <span className="sketch__button" />
    </span>
  );
}

function SketchAnswer({ kind }: { kind: QuestionKind }) {
  switch (kind) {
    case "rating":
      return (
        <span className="sketch__row">
          {[1, 2, 3, 4, 5].map((value) => (
            <Star key={value} className={`sketch__star ${value < 5 ? "is-on" : ""}`} />
          ))}
        </span>
      );
    case "scale":
      return (
        <span className="sketch__row sketch__row--scale">
          {Array.from({ length: 11 }, (_, value) => (
            <span key={value} className={`sketch__step ${value === 8 ? "is-on" : ""}`} />
          ))}
        </span>
      );
    case "single_choice":
    case "checkboxes":
      return [true, false].map((on) => (
        <span className="sketch__row" key={String(on)}>
          <span className={`sketch__mark sketch__mark--${kind} ${on ? "is-on" : ""}`} />
          <span className="sketch__line sketch__line--option" />
        </span>
      ));
    default:
      return <span className={`sketch__field ${kind === "long_text" ? "sketch__field--long" : ""}`} />;
  }
}
