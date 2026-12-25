import { CircleAlert, LoaderCircle } from "lucide-react";
import { useSyncExternalStore } from "react";

type Toast = { text: string; kind: "busy" | "error" } | null;

let current: Toast = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

/** Shows one short message at the bottom of the page. Errors go away by themselves. */
export function toast(next: Toast) {
  clearTimeout(timer);
  current = next;
  if (next?.kind === "error") timer = setTimeout(() => toast(null), 6_000);
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function Toaster() {
  const message = useSyncExternalStore(subscribe, () => current);
  return (
    <div className="toaster" role="status">
      {message && (
        <p className={`toast toast--${message.kind}`}>
          {message.kind === "busy" ? (
            <LoaderCircle className="icon icon--spin" aria-hidden />
          ) : (
            <CircleAlert className="icon" aria-hidden />
          )}
          {message.text}
        </p>
      )}
    </div>
  );
}
