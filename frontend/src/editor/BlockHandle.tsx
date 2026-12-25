import type { Editor } from "@tiptap/core";
import { NodeSelection, type Transaction } from "@tiptap/pm/state";
import { GripVertical, Plus } from "lucide-react";
import { type DragEvent, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import type { Block, Condition, QuestionAttrs } from "../api/types";
import { canDecide, choicesOf } from "../form/conditions";
import { Popover } from "../ui/Popover";
import { BlockMenu } from "./BlockMenu";
import { deleteBlock, duplicateBlock, focusBlock, insertFollowUp, moveBlock, setBlockAttrs, turnInto } from "./blocks";
import { ConditionEditor } from "./ConditionEditor";
import { SearchList } from "./InsertList";
import { MENU_ITEMS } from "./kinds";
import { choosePictureFor, insertItem } from "./pictures";

const HANDLE_HEIGHT = 28;
const CONDITION_LINE = 28;
type Target = { pos: number; top: number };

/** The `+` button and drag handle beside the hovered block, or the one holding the cursor. */
export function BlockHandle({ editor, frame }: { editor: Editor; frame: RefObject<HTMLDivElement | null> }) {
  const [target, setTarget] = useState<Target | null>(null);
  const [open, setOpen] = useState<"insert" | "menu" | "condition" | null>(null);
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
      // A condition adds a line above a text.
      const label = firstLine === dom && dom.classList.contains("is-conditional") ? CONDITION_LINE : 0;
      const rect = firstLine.getBoundingClientRect();
      const lineHeight = Math.min(parseFloat(getComputedStyle(firstLine).lineHeight) || rect.height, rect.height);
      const top = rect.top - frame.current.getBoundingClientRect().top + label + (lineHeight - HANDLE_HEIGHT) / 2;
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
          <SearchList onSelect={(item) => act(() => insertItem(editor, target.pos, item))()} />
        </Popover>
      )}
      {open === "menu" && grip.current && (
        <Popover className="menu menu--handle" takeFocus anchor={grip.current} onClose={close}>
          <BlockMenu
            question={isQuestion ? attrs : null}
            currentItem={currentItem}
            hasCondition={Boolean(node.attrs.show_if)}
            canMoveUp={target.pos > 0}
            canMoveDown={target.pos + node.nodeSize < editor.state.doc.content.size}
            onRequired={act(() => setBlockAttrs(editor, target.pos, { required: !attrs.required }))}
            onTurnInto={(item) => act(() => turnInto(editor, target.pos, item.choice))()}
            onFollowUp={() => {
              const first = choicesOf(attrs)[0];
              if (!first) return close();
              // Points at the new question, so that its answer can be picked right away.
              pointAt(insertFollowUp(editor, target.pos, first.value));
              setOpen("condition");
            }}
            onCondition={() => setOpen("condition")}
            onPicture={act(() => choosePictureFor(editor, target.pos))}
            onRemovePicture={act(() => setBlockAttrs(editor, target.pos, { image_id: null, image_alt: "" }))}
            onMove={(direction) => {
              close();
              pointAt(moveBlock(editor, target.pos, direction));
            }}
            onDuplicate={act(() => duplicateBlock(editor, target.pos))}
            onDelete={act(() => deleteBlock(editor, target.pos))}
          />
        </Popover>
      )}
      {open === "condition" && grip.current && (
        <Popover className="menu condition" anchor={grip.current} onClose={close}>
          <ConditionEditor
            key={target.pos}
            condition={(node.attrs.show_if as Condition | null) ?? null}
            sources={blocksAbove(editor, target.pos).filter(
              (block) => block.type === "question" && canDecide(block.attrs.kind),
            )}
            onChange={(show_if) => setBlockAttrs(editor, target.pos, { show_if })}
            onClose={() => {
              close();
              // Ready to type the question, or to go on writing.
              if (node.isTextblock) focusBlock(editor, target.pos);
            }}
          />
        </Popover>
      )}
    </div>
  );
}

const blocksAbove = (editor: Editor, pos: number): Block[] => {
  const blocks: Block[] = [];
  editor.state.doc.forEach((node, at) => {
    if (at < pos) blocks.push(node.toJSON() as Block);
  });
  return blocks;
};
