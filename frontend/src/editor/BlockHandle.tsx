import type { Editor } from "@tiptap/core";
import { NodeSelection, type Transaction } from "@tiptap/pm/state";
import { Asterisk, Check, ChevronRight, Copy, GripVertical, Plus, Repeat2, Trash2 } from "lucide-react";
import { type DragEvent, type KeyboardEvent, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import type { QuestionAttrs } from "../api/types";
import { Popover } from "../ui/Popover";
import { deleteBlock, duplicateBlock, insertAfter, setQuestionAttrs, turnInto } from "./blocks";
import { InsertList, nextActive } from "./InsertList";
import { bestMatch, filterItems, MENU_ITEMS, type MenuItem } from "./kinds";

const HANDLE_HEIGHT = 28;
type Target = { pos: number; top: number };

/** The `+` button and drag handle beside the hovered block, or the one holding the cursor. */
export function BlockHandle({ editor, frame }: { editor: Editor; frame: RefObject<HTMLDivElement | null> }) {
  const [target, setTarget] = useState<Target | null>(null);
  const [open, setOpen] = useState<"insert" | "menu" | null>(null);
  const plus = useRef<HTMLButtonElement>(null);
  const grip = useRef<HTMLButtonElement>(null);
  const chip = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const current = useRef<number | null>(null);

  const pointAt = useCallback(
    (pos: number | null) => {
      const dom = pos === null ? null : editor.view.nodeDOM(pos);
      current.current = dom instanceof HTMLElement ? pos : null;
      if (pos === null || !(dom instanceof HTMLElement) || !frame.current) return setTarget(null);
      const firstLine = dom.querySelector(".question__title") ?? dom;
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
    if (chip.current) event.dataTransfer.setDragImage(chip.current, -12, 20);
    // Tells ProseMirror this is a move, so that the drop removes the original.
    view.dragging = { slice, move: true };
    dragging.current = true;
    frame.current?.classList.add("is-dragging");
    setOpen(null);
  };
  const onDragEnd = () => {
    dragging.current = false;
    frame.current?.classList.remove("is-dragging");
    editor.view.dragging = null;
    // The drop changed positions, so the old target may now be another block.
    followCursor();
  };

  const close = () => setOpen(null);
  const act = (action: () => void) => () => {
    close();
    action();
  };

  const isQuestion = node.type.name === "question";
  const attrs = node.attrs as QuestionAttrs;
  const currentItem = MENU_ITEMS.find(({ choice }) =>
    choice.type === "question"
      ? isQuestion && choice.kind === attrs.kind
      : choice.type === node.type.name && (choice.type !== "heading" || choice.level === node.attrs.level),
  );

  return (
    <div className="gutter" style={{ top: target.top }}>
      <button
        ref={plus}
        type="button"
        className="icon-btn icon-btn--small"
        aria-label="Add a block below"
        aria-expanded={open === "insert"}
        onClick={() => setOpen(open === "insert" ? null : "insert")}
      >
        <Plus className="icon" aria-hidden />
      </button>
      <button
        ref={grip}
        type="button"
        className="icon-btn icon-btn--small"
        data-grip=""
        aria-label="Drag to move, click for options"
        aria-haspopup="menu"
        aria-expanded={open === "menu"}
        draggable
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onClick={() => setOpen(open === "menu" ? null : "menu")}
      >
        <GripVertical className="icon" aria-hidden />
      </button>
      {/* What follows the pointer while dragging. The browser needs it on the page to draw it. */}
      <div className="drag-chip drag-image" ref={chip} aria-hidden>
        {currentItem && <currentItem.icon className="icon" />}
        {node.textContent.slice(0, 60) || currentItem?.label}
      </div>

      {open === "insert" && plus.current && (
        <Popover className="menu" anchor={plus.current} onClose={close}>
          <SearchList onSelect={(item) => act(() => insertAfter(editor, target.pos, item.choice))()} />
        </Popover>
      )}
      {open === "menu" && grip.current && (
        <Popover className="menu menu--handle" anchor={grip.current} onClose={close}>
          <BlockMenu
            question={isQuestion ? attrs : null}
            currentItem={currentItem}
            onRequired={act(() => setQuestionAttrs(editor, target.pos, { required: !attrs.required }))}
            onTurnInto={(item) => act(() => turnInto(editor, target.pos, item.choice))()}
            onDuplicate={act(() => duplicateBlock(editor, target.pos))}
            onDelete={act(() => deleteBlock(editor, target.pos))}
          />
        </Popover>
      )}
    </div>
  );
}

function SearchList({ onSelect }: { onSelect: (item: MenuItem) => void }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const found = filterItems(query);

  return (
    <>
      <input
        autoFocus
        className="field menu__search"
        placeholder="Search blocks"
        aria-label="Search blocks"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(bestMatch(filterItems(event.target.value), event.target.value));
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
        <InsertList
          label="Add a block"
          items={found}
          query={query}
          active={active}
          onActive={setActive}
          onSelect={onSelect}
        />
      ) : (
        <p className="menu__group">No blocks match “{query}”</p>
      )}
    </>
  );
}

/** Moves the side menu up when the window is too short to show all of it. */
function keepOnScreen(menu: HTMLDivElement | null) {
  if (!menu) return;
  const below = menu.getBoundingClientRect().bottom - (window.innerHeight - 8);
  if (below > 0) menu.style.transform = `translateY(${-below}px)`;
}

type BlockMenuProps = {
  question: QuestionAttrs | null;
  currentItem: MenuItem | undefined;
  onRequired: () => void;
  onTurnInto: (item: MenuItem) => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

function BlockMenu({ question, currentItem, onRequired, onTurnInto, onDuplicate, onDelete }: BlockMenuProps) {
  const [choosing, setChoosing] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => menu.current?.querySelector("button")?.focus(), []);

  const onKeyDown = (event: KeyboardEvent) => {
    const list = (event.target as HTMLElement).closest('[role="menu"]');
    const items = [...(list?.querySelectorAll<HTMLElement>(":scope > button") ?? [])];
    const next = nextActive(event.key, items.indexOf(event.target as HTMLElement), items.length);
    if (next === null) return;
    event.preventDefault();
    items[next]?.focus();
  };

  return (
    <div role="menu" aria-label="Block options" ref={menu} onKeyDown={onKeyDown}>
      {question && (
        <button
          type="button"
          role="menuitemcheckbox"
          aria-checked={question.required}
          className="menu__item"
          onClick={onRequired}
        >
          <Asterisk className="icon" aria-hidden />
          Required
          <span className="switch switch--small menu__switch" aria-checked={question.required}>
            <span className="switch__track" />
          </span>
        </button>
      )}
      {currentItem?.id !== "divider" && (
        <button
          type="button"
          role="menuitem"
          aria-haspopup="menu"
          aria-expanded={choosing}
          className="menu__item"
          onClick={() => setChoosing(!choosing)}
        >
          <Repeat2 className="icon" aria-hidden />
          Turn into
          <ChevronRight className="icon" aria-hidden />
        </button>
      )}
      {choosing && (
        <div className="menu menu--sub" role="menu" aria-label="Turn into" ref={keepOnScreen}>
          {MENU_ITEMS.filter((item) => item.id !== "divider").map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitemradio"
              aria-checked={item === currentItem}
              className="menu__item"
              onClick={() => onTurnInto(item)}
            >
              <item.icon className="icon" aria-hidden />
              {item.label}
              {item === currentItem && <Check className="icon" aria-hidden />}
            </button>
          ))}
        </div>
      )}
      <button type="button" role="menuitem" className="menu__item" onClick={onDuplicate}>
        <Copy className="icon" aria-hidden />
        Duplicate
      </button>
      <div className="menu__line" />
      <button type="button" role="menuitem" className="menu__item menu__item--danger" onClick={onDelete}>
        <Trash2 className="icon" aria-hidden />
        Delete
      </button>
    </div>
  );
}
