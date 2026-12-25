import { EditorContent, useEditor } from "@tiptap/react";
import { useRef, useState } from "react";
import type { Design, FormDoc } from "../api/types";
import { designClass } from "../design/design";
import { BlockHandle } from "./BlockHandle";
import { continueBelow, focusBlock } from "./blocks";
import { createExtensions } from "./extensions";
import { QuestionErrors } from "./QuestionView";
import { SlashMenu, SlashStore } from "./SlashMenu";
import { TextToolbar } from "./TextToolbar";
import "../form/form.css";
import "./editor.css";

type Props = {
  title: string;
  doc: FormDoc;
  design: Design;
  errors?: Record<string, string>;
  onTitleChange: (title: string) => void;
  onDocChange: (doc: FormDoc) => void;
};

const EMPTY: FormDoc = { type: "doc", content: [{ type: "paragraph" }] };
const NO_ERRORS = {};

/** Owns the document while mounted. To load another one, remount it with a new `key`. */
export function FormEditor({ title: initialTitle, doc, design, errors = NO_ERRORS, onTitleChange, onDocChange }: Props) {
  const [title, setTitle] = useState(initialTitle);
  const [slash] = useState(() => new SlashStore());
  const [extensions] = useState(() => createExtensions(slash));
  const frame = useRef<HTMLDivElement>(null);
  const editor = useEditor({
    extensions,
    content: doc.content.length ? doc : EMPTY,
    editorProps: { attributes: { "aria-label": "Form content", role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor }) => onDocChange(editor.getJSON() as FormDoc),
  });

  const writeAtEnd = () => {
    const last = editor.state.doc.lastChild;
    if (last) continueBelow(editor, editor.state.doc.content.size - last.nodeSize);
  };

  return (
    <main className={`fill ${designClass(design)}`}>
      <div className="page page--editor">
        <textarea
          className="page__title title-input"
          rows={1}
          maxLength={200}
          value={title}
          placeholder="Form title"
          aria-label="Form title"
          autoFocus={initialTitle === ""}
          onChange={(event) => {
            const value = event.target.value.replace(/\s*\n\s*/g, " ");
            setTitle(value);
            onTitleChange(value);
          }}
          onKeyDown={(event) => {
            if ((event.key !== "Enter" && event.key !== "ArrowDown") || event.nativeEvent.isComposing) return;
            event.preventDefault();
            focusBlock(editor, 0);
          }}
        />
        <div className="editor-frame" ref={frame}>
          <QuestionErrors value={errors}>
            <EditorContent editor={editor} />
          </QuestionErrors>
          <BlockHandle editor={editor} frame={frame} />
        </div>
        <SlashMenu store={slash} />
        <TextToolbar editor={editor} />
        <div className="write-at-end" onClick={writeAtEnd} aria-hidden />
        <div className="block block--submit">
          <button
            type="button"
            className="btn btn--large btn--primary btn--inactive"
            aria-disabled="true"
            title="People can submit once the form is published."
          >
            Submit
          </button>
        </div>
      </div>
    </main>
  );
}
