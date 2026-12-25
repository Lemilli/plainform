import type { ReactNode } from "react";

/** A page that only says something: thank you, closed, not found, failed to load. */
export function Message({ form, title, children }: { form?: string; title: string; children: ReactNode }) {
  return (
    <main className="page">
      <div className="message">
        {form && <p className="message__form">{form}</p>}
        <h1 className="page__title">{title}</h1>
        {children}
      </div>
    </main>
  );
}
