import type { Ref } from "react";
import { Link } from "react-router";
import "./summary.css";

export type View = "table" | "summary";

type Props = { view: View; tableLink: Ref<HTMLAnchorElement> };

/** Links rather than buttons, because the choice is part of the address. */
export function ViewSwitch({ view, tableLink }: Props) {
  return (
    <nav className="view-switch" aria-label="View">
      <Link to="?view=summary" aria-current={view === "summary" ? "page" : undefined}>
        Summary
      </Link>
      <Link to="?" ref={tableLink} aria-current={view === "table" ? "page" : undefined}>
        Table
      </Link>
    </nav>
  );
}
