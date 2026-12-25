import { type ComponentProps, useLayoutEffect, useRef, useState } from "react";

type Props = Omit<ComponentProps<"input">, "value" | "onChange"> & {
  value: string;
  onValue: (value: string) => void;
};

/**
 * A text input whose value lives in the document. Block views re-render a moment after each
 * change, which would move the caret to the end of a plain controlled input. This one shows
 * typed text at once and only takes over document values that it did not send itself (undo).
 */
export function BlockInput({ value, onValue, ...props }: Props) {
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

  return (
    <input
      {...props}
      value={text}
      onChange={(event) => {
        sent.current.push(event.target.value);
        setText(event.target.value);
        onValue(event.target.value);
      }}
    />
  );
}
