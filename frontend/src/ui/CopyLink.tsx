import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export const publicUrl = (publicId: string) => `${window.location.origin}/f/${publicId}`;

/** The public link with a copy button. If the browser refuses, the link is selected instead. */
export function CopyLink({ publicId }: { publicId: string }) {
  const [state, setState] = useState<"idle" | "copied" | "selected">("idle");
  const input = useRef<HTMLInputElement>(null);
  const url = publicUrl(publicId);

  useEffect(() => {
    if (state !== "copied") return;
    const timer = setTimeout(() => setState("idle"), 2_000);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
    } catch {
      input.current?.select();
      setState("selected");
    }
  };

  return (
    <>
      <div className="copy-row">
        <input
          ref={input}
          className="field"
          readOnly
          value={url}
          aria-label="Form link"
          onFocus={(e) => e.target.select()}
        />
        <button type="button" className="btn btn--primary" data-first onClick={copy}>
          {state === "copied" ? <Check className="icon" aria-hidden /> : <Copy className="icon" aria-hidden />}
          <span role="status">{state === "copied" ? "Copied" : "Copy link"}</span>
        </button>
      </div>
      {state === "selected" && <p className="hint">The link is selected. Copy it with your keyboard.</p>}
    </>
  );
}
