import type { Editor } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Design, FormDoc } from "../api/types";
import { designClass } from "../design/design";
import { Cover, Logo } from "../images/Picture";
import { picturesIn } from "../images/upload";
import { Popover } from "../ui/Popover";
import { Tip } from "../ui/Tip";
import { BlockHandle } from "./BlockHandle";
import { continueBelow, focusBlock } from "./blocks";
import { createExtensions } from "./extensions";
import { SearchList } from "./InsertList";
import { insertItem, insertPicture } from "./pictures";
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
export function FormEditor({
  title: initialTitle,
  doc,
  design,
  errors = NO_ERRORS,
  onTitleChange,
  onDocChange,
}: Props) {
  const [title, setTitle] = useState(initialTitle);
  const [slash] = useState(() => new SlashStore());
  const [extensions] = useState(() => createExtensions(slash));
  const frame = useRef<HTMLDivElement>(null);
  const adder = useRef<HTMLButtonElement>(null);
  const [adding, setAdding] = useState(false);
  const live = useRef<Editor>(null);
  const editor = useEditor({
    extensions,
    content: doc.content.length ? doc : EMPTY,
    editorProps: {
      attributes: { "aria-label": "Form content", role: "textbox", "aria-multiline": "true" },
      // Pasting or dropping a picture file adds it at that place.
      handlePaste: (view, event) => addFile(live.current, view.state.selection.from, event.clipboardData),
      handleDrop: (view, event, _slice, moved) => {
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
        return !moved && addFile(live.current, at?.pos ?? 0, event.dataTransfer);
      },
    },
    onUpdate: ({ editor }) => onDocChange(editor.getJSON() as FormDoc),
  });

  useEffect(() => {
    live.current = editor;
  });

  const writeAtEnd = () => {
    const last = editor.state.doc.lastChild;
    if (last) continueBelow(editor, editor.state.doc.content.size - last.nodeSize);
  };

  const lastBlock = () => editor.state.doc.content.size - (editor.state.doc.lastChild?.nodeSize ?? 0);

  return (
    <main className={`fill ${designClass(design)}`}>
      <Cover id={design.cover} />
      <div className="page page--editor">
        <Logo id={design.logo} onCover={Boolean(design.cover)} />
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
        <button
          ref={adder}
          type="button"
          className="add-block"
          aria-expanded={adding}
          onClick={() => setAdding(!adding)}
        >
          <Plus className="icon" aria-hidden />
          Add a question
        </button>
        {adding && adder.current && (
          <Popover className="menu" anchor={adder.current} onClose={() => setAdding(false)}>
            <SearchList
              onSelect={(item) => {
                setAdding(false);
                insertItem(editor, lastBlock(), item);
              }}
            />
          </Popover>
        )}
        <div className="block block--submit">
          <Tip text="People can submit once the form is published. Use Preview to try it.">
            {(tip) => (
              <button
                type="button"
                className="btn btn--large btn--primary btn--inactive"
                aria-disabled="true"
                aria-describedby={tip}
              >
                Submit
              </button>
            )}
          </Tip>
        </div>
      </div>
    </main>
  );
}

function addFile(editor: Editor | null, pos: number, data: DataTransfer | null): boolean {
  const [file] = picturesIn(data);
  // Spreadsheets put a picture of the cells next to their text. The text is what people want.
  if (!file || !editor || data?.getData("text/plain").trim()) return false;
  const $pos = editor.state.doc.resolve(Math.min(pos, editor.state.doc.content.size));
  void insertPicture(editor, $pos.depth ? $pos.before(1) : $pos.pos, file);
  return true;
}
