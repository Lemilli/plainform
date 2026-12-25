import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { Bold, Italic, Link, Underline, Unlink } from "lucide-react";
import { useState } from "react";

/** Adds https:// to bare addresses. Returns null for anything that is not a safe link. */
export function normalizeLink(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  const withScheme = /^(https?:\/\/|mailto:)/i.test(value)
    ? value
    : /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(value)
      ? `mailto:${value}`
      : `https://${value}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol === "mailto:") return url.href;
    return url.hostname.includes(".") || url.hostname === "localhost" ? url.href : null;
  } catch {
    return null;
  }
}

export function TextToolbar({ editor }: { editor: Editor }) {
  const [link, setLink] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      underline: editor.isActive("underline"),
      link: editor.isActive("link"),
    }),
  });

  const closeLink = () => {
    setLink(null);
    setInvalid(false);
  };
  const saveLink = () => {
    const href = normalizeLink(link ?? "");
    if (!href) return setInvalid(true);
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    closeLink();
  };

  const marks = [
    { name: "bold", label: "Bold", icon: Bold },
    { name: "italic", label: "Italic", icon: Italic },
    { name: "underline", label: "Underline", icon: Underline },
  ] as const;

  return (
    <BubbleMenu
      editor={editor}
      className="toolbar toolbar--inline"
      options={{ placement: "top", onHide: closeLink }}
      shouldShow={({ state, editor }) => {
        const { from, to, $from, $to } = state.selection;
        const isText = (name: string) => name === "paragraph" || name === "heading";
        return editor.isEditable && from !== to && isText($from.parent.type.name) && isText($to.parent.type.name);
      }}
    >
      {link === null ? (
        <>
          {marks.map(({ name, label, icon: Icon }) => (
            <button
              key={name}
              type="button"
              className="icon-btn"
              aria-label={label}
              title={label}
              aria-pressed={active[name]}
              onClick={() => editor.chain().focus().toggleMark(name).run()}
            >
              <Icon className="icon" aria-hidden />
            </button>
          ))}
          <span className="toolbar__line" />
          <button
            type="button"
            className="icon-btn"
            aria-label="Add a link"
            title="Add a link"
            aria-pressed={active.link}
            onClick={() => setLink(editor.getAttributes("link").href ?? "")}
          >
            <Link className="icon" aria-hidden />
          </button>
          {active.link && (
            <button
              type="button"
              className="icon-btn"
              aria-label="Remove link"
              title="Remove link"
              onClick={() => editor.chain().focus().extendMarkRange("link").unsetLink().run()}
            >
              <Unlink className="icon" aria-hidden />
            </button>
          )}
        </>
      ) : (
        <form
          className="toolbar__link"
          onSubmit={(event) => {
            event.preventDefault();
            saveLink();
          }}
        >
          <input
            className="field"
            autoFocus
            value={link}
            placeholder="Paste a link"
            aria-label="Link address"
            aria-invalid={invalid}
            onChange={(event) => {
              setLink(event.target.value);
              setInvalid(false);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.stopPropagation();
              closeLink();
              editor.commands.focus();
            }}
          />
          <button type="submit" className="btn btn--quiet">
            Add link
          </button>
        </form>
      )}
    </BubbleMenu>
  );
}
