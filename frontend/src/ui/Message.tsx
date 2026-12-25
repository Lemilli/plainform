import { LoaderCircle } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";

type Props = { form?: string; title: string; announce?: boolean; children: ReactNode };

/** Appears only if loading takes a moment, so that fast pages don't flicker. */
export function Loading() {
  return (
    <p className="loading" role="status">
      <LoaderCircle className="icon icon--spin" aria-hidden />
      Loading…
    </p>
  );
}

/**
 * A page that only says something: thank you, closed, not found, failed to load. Set `announce`
 * when it replaces what the person was using, so that screen readers read it out.
 */
export function Message({ form, title, announce, children }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (announce) heading.current?.focus();
  }, [announce]);

  return (
    <main className="page">
      <div className="message">
        {form && <p className="message__form">{form}</p>}
        <h1 className="page__title" ref={heading} tabIndex={-1}>
          {title}
        </h1>
        {children}
      </div>
    </main>
  );
}
