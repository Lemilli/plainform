import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";

type Props = {
  id: string;
  title: string;
  responses: number;
  fresh?: number;
  tab: "edit" | "responses";
  children?: ReactNode;
};

export function FormTopBar({ id, title, responses, fresh = 0, tab, children }: Props) {
  return (
    <header className="topbar topbar--form topbar--sticky">
      <div className="topbar__side">
        <Link className="btn btn--quiet" to="/">
          <ArrowLeft className="icon" aria-hidden />
          <span className="btn__label btn__label--wide">My forms</span>
        </Link>
        <span className={`topbar__title ${title ? "" : "topbar__title--empty"}`}>{title || "Untitled"}</span>
      </div>
      <nav className="tabs" aria-label="Form">
        <Link className="tab" to={`/forms/${id}/edit`} aria-current={tab === "edit" ? "page" : undefined}>
          Edit
        </Link>
        <Link className="tab" to={`/forms/${id}/responses`} aria-current={tab === "responses" ? "page" : undefined}>
          Responses
          {responses > 0 && <span className="tab__count">{responses}</span>}
          {fresh > 0 && <span className="new-count">{fresh} new</span>}
        </Link>
      </nav>
      <div className="topbar__side topbar__side--end">{children}</div>
    </header>
  );
}
