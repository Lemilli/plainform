import { type ComponentProps, useLayoutEffect, useRef, useState } from "react";

type Props = Omit<ComponentProps<"input">, "value" | "onChange" | "ref"> & {
  value: string;
  onValue: (value: string) => void;
  multiline?: boolean;
};

/**
 * A text input whose value lives in the document. Block views re-render a moment after each
 * change, which would move the caret to the end of a plain controlled input. This one shows
 * typed text at once and only takes over document values that it did not send itself (undo).
 */
export function BlockInput({ value, onValue, multiline, ...props }: Props) {
  const [text, setText] = useState(value);
  const sent = useRef<string[]>([]);

  useLayoutEffect(() => {
    const index = sent.current.indexOf(value);
    if (index >= 0) {
      sent.current.splice(0, index + 1);
      return;
    }
    sent.current = [];
    setText(value);
  }, [value]);

  const field = {
    ...props,
    value: text,
    onChange: (event: { target: { value: string } }) => {
      const next = event.target.value.replace(/\n/g, " ");
      sent.current.push(next);
      setText(next);
      onValue(next);
    },
  };
  return multiline ? <textarea {...(field as ComponentProps<"textarea">)} rows={4} /> : <input {...field} />;
}
