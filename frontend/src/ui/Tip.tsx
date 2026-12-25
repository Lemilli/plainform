import { type ReactNode, useId } from "react";

/** Explains a control on hover, on keyboard focus, and on tap. Without text it adds nothing. */
export function Tip({ text, children }: { text: string | null; children: (id: string | undefined) => ReactNode }) {
  const id = useId();
  if (!text) return children(undefined);
  return (
    <span className="tip">
      {children(id)}
      <span className="tip__text" role="tooltip" id={id}>
        {text}
      </span>
    </span>
  );
}
