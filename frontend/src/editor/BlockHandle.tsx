import type { Editor } from "@tiptap/core";
import { NodeSelection, type Transaction } from "@tiptap/pm/state";
import { ArrowLeft, Copy, GripVertical, Plus, RefreshCw, Trash2 } from "lucide-react";
import { type DragEvent, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import type { QuestionAttrs } from "../api/types";
import { Popover } from "../ui/Popover";
import { deleteBlock, duplicateBlock, insertAfter, setQuestionAttrs, turnInto } from "./blocks";
import { InsertList, nextActive } from "./InsertList";
import { filterItems, MENU_ITEMS, type MenuItem } from "./kinds";

const HANDLE_HEIGHT = 28;
type Target = { pos: number; top: number };

/** The `+` button and drag handle beside the hovered block, or the one holding the cursor. */
export function BlockHandle({ editor, frame }: { editor: Editor; frame: RefObject<HTMLDivElement | null> }) {
  const [target, setTarget] = useState<Target | null>(null);
  const [open, setOpen] = useState<"insert" | "menu" | null>(null);
  const plus = useRef<HTMLButtonElement>(null);
  const grip = useRef<HTMLButtonElement>(null);
  const dragging = useRef(false);
  const current = useRef<number | null>(null);

  const pointAt = useCallback(
    (pos: number | null) => {
      const dom = pos === null ? null : editor.view.nodeDOM(pos);
      current.current = dom instanceof HTMLElement ? pos : null;
      if (pos === null || !(dom instanceof HTMLElement) || !frame.current) return setTarget(null);
      const firstLine = dom.querySelector("[data-question-title]") ?? dom;
      const rect = firstLine.getBoundingClientRect();
      const lineHeight = Math.min(parseFloat(getComputedStyle(firstLine).lineHeight) || rect.height, rect.height);
      const top = rect.top - frame.current.getBoundingClientRect().top + (lineHeight - HANDLE_HEIGHT) / 2;
      setTarget((old) => (old?.pos === pos && old.top === top ? old : { pos, top }));
    },
    [editor, frame],
  );

  const followCursor = useCallback(() => {
    if (dragging.current) return;
    const { $from } = editor.state.selection;
    pointAt($from.depth > 0 ? $from.before(1) : $from.nodeAfter ? $from.pos : null);
  }, [editor, pointAt]);

  useEffect(() => {
    const element = frame.current;
    if (!element || open) return;

    const followMouse = (event: MouseEvent) => {
      if (dragging.current) return;
      let hit: number | null = null;
      editor.state.doc.forEach((_, pos) => {
        const dom = editor.view.nodeDOM(pos);
        if (hit !== null || !(dom instanceof HTMLElement)) return;
        const rect = dom.getBoundingClientRect();
        if (event.clientY >= rect.top - 4 && event.clientY <= rect.bottom + 4) hit = pos;
      });
      if (hit !== null) pointAt(hit);
    };

    // Moving the cursor brings the handle along. Other changes, such as a menu action on a
    // block without the cursor, leave it at the same block.
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      if (transaction.selectionSet) followCursor();
      else if (current.current !== null) pointAt(transaction.mapping.map(current.current));
    };
    const layout = new ResizeObserver(() => pointAt(current.current));

    element.addEventListener("mousemove", followMouse);
    editor.on("transaction", onTransaction);
    layout.observe(element);
    return () => {
      element.removeEventListener("mousemove", followMouse);
      editor.off("transaction", onTransaction);
      layout.disconnect();
    };
  }, [editor, frame, open, pointAt, followCursor]);

  if (!target) return null;
  const node = editor.state.doc.nodeAt(target.pos);
  if (!node) return null;

  const onDragStart = (event: DragEvent) => {
    const { view } = editor;
    const selection = NodeSelection.create(view.state.doc, target.pos);
    view.dispatch(view.state.tr.setSelection(selection));
    const slice = selection.content();
    const { dom, text } = view.serializeForClipboard(slice);
    event.dataTransfer.clearData();
    event.dataTransfer.setData("text/html", dom.innerHTML);
    event.dataTransfer.setData("text/plain", text);
    event.dataTransfer.effectAllowed = "move";
    const block = view.nodeDOM(target.pos);
    if (block instanceof HTMLElement) event.dataTransfer.setDragImage(block, 0, 0);
    // Tells ProseMirror this is a move, so that the drop removes the original.
    view.dragging = { slice, move: true };
    dragging.current = true;
    setOpen(null);
  };
  const onDragEnd = () => {
    dragging.current = false;
    editor.view.dragging = null;
    // The drop changed positions, so the old target may now be another block.
    followCursor();
  };

  const close = () => setOpen(null);
  const act = (action: () => void) => () => {
    close();
    action();
  };

  return (
    <div className="block-handle" style={{ top: target.top }}>
      <button
        ref={plus}
        type="button"
        className="icon-button"
        aria-label="Add a block below"
        aria-expanded={open === "insert"}
        onClick={() => setOpen(open === "insert" ? null : "insert")}
      >
        <Plus size={18} aria-hidden />
      </button>
      <button
        ref={grip}
        type="button"
        className="icon-button block-grip"
        aria-label="Block menu. Drag to move."
        aria-expanded={open === "menu"}
        draggable
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onClick={() => setOpen(open === "menu" ? null : "menu")}
      >
        <GripVertical size={18} aria-hidden />
      </button>

      {open === "insert" && plus.current && (
        <Popover anchor={plus.current} onClose={close}>
          <SearchList onSelect={(item) => act(() => insertAfter(editor, target.pos, item.choice))()} />
        </Popover>
      )}
      {open === "menu" && grip.current && (
        <Popover anchor={grip.current} onClose={close}>
          <BlockMenu
            question={node.type.name === "question" ? (node.attrs as QuestionAttrs) : null}
            canTurnInto={node.type.name !== "horizontalRule"}
            onRequired={act(() =>
              setQuestionAttrs(editor, target.pos, { required: !(node.attrs as QuestionAttrs).required }),
            )}
            onTurnInto={(item) => act(() => turnInto(editor, target.pos, item.choice))()}
            onDuplicate={act(() => duplicateBlock(editor, target.pos))}
            onDelete={act(() => deleteBlock(editor, target.pos))}
          />
        </Popover>
      )}
    </div>
  );
}

function SearchList({ onSelect, items = MENU_ITEMS }: { onSelect: (item: MenuItem) => void; items?: MenuItem[] }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const found = filterItems(query, items);

  return (
    <>
      <input
        autoFocus
        className="menu-search"
        placeholder="Search blocks"
        aria-label="Search blocks"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={(event) => {
          const next = nextActive(event.key, active, found.length);
          if (next !== null) setActive(next);
          else if (event.key === "Enter" && found[active]) onSelect(found[active]);
          else return;
          event.preventDefault();
        }}
      />
      {found.length ? (
        <InsertList label="Blocks" items={found} active={active} onActive={setActive} onSelect={onSelect} />
      ) : (
        <p className="menu-empty">No blocks match "{query}"</p>
      )}
    </>
  );
}

type BlockMenuProps = {
  question: QuestionAttrs | null;
  canTurnInto: boolean;
  onRequired: () => void;
  onTurnInto: (item: MenuItem) => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

function BlockMenu({ question, canTurnInto, onRequired, onTurnInto, onDuplicate, onDelete }: BlockMenuProps) {
  const [choosing, setChoosing] = useState(false);
  if (choosing) {
    return (
      <>
        <button type="button" className="menu-item" onClick={() => setChoosing(false)}>
          <ArrowLeft size={18} aria-hidden />
          Turn into
        </button>
        <SearchList
          items={MENU_ITEMS.filter((item) => item.id !== "divider" && item.id !== question?.kind)}
          onSelect={onTurnInto}
        />
      </>
    );
  }
  return (
    <div className="menu">
      {question && (
        <button type="button" role="switch" aria-checked={question.required} className="menu-item" onClick={onRequired}>
          Required
          <span className="switch" aria-hidden />
        </button>
      )}
      {canTurnInto && (
        <button type="button" className="menu-item" onClick={() => setChoosing(true)}>
          <RefreshCw size={18} aria-hidden />
          Turn into
        </button>
      )}
      <button type="button" className="menu-item" onClick={onDuplicate}>
        <Copy size={18} aria-hidden />
        Duplicate
      </button>
      <button type="button" className="menu-item is-danger" onClick={onDelete}>
        <Trash2 size={18} aria-hidden />
        Delete
      </button>
    </div>
  );
}
