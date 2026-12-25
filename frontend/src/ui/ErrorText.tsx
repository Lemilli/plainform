import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

export function ErrorText({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <p className="error" role="alert" id={id}>
      <CircleAlert className="icon icon--small" aria-hidden />
      {children}
    </p>
  );
}
