import {
  ArrowDown,
  ArrowUp,
  Asterisk,
  Check,
  ChevronRight,
  Copy,
  CornerDownRight,
  Image as ImageIcon,
  ImageOff,
  Repeat2,
  Split,
  Trash2,
} from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import type { QuestionAttrs } from "../api/types";
import { canDecide } from "../form/conditions";
import { nextActive } from "./InsertList";
import { MENU_ITEMS, type MenuItem } from "./kinds";

/** Moves the side menu up when the window is too short to show all of it. */
function keepOnScreen(menu: HTMLDivElement | null) {
  if (!menu) return;
  const below = menu.getBoundingClientRect().bottom - (window.innerHeight - 8);
  if (below > 0) menu.style.transform = `translateY(${-below}px)`;
}

type Props = {
  question: QuestionAttrs | null;
  currentItem: MenuItem | undefined;
  hasCondition: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onRequired: () => void;
  onTurnInto: (item: MenuItem) => void;
  onFollowUp: () => void;
  onCondition: () => void;
  onPicture: () => void;
  onRemovePicture: () => void;
  onMove: (direction: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

export function BlockMenu({ question, currentItem, hasCondition, canMoveUp, canMoveDown, ...on }: Props) {
  const [choosing, setChoosing] = useState(false);

  const onKeyDown = (event: KeyboardEvent) => {
    const list = (event.target as HTMLElement).closest('[role="menu"]');
    const items = [
      ...(list?.querySelectorAll<HTMLElement>(":scope > button:enabled, :scope > .menu__pair > button:enabled") ?? []),
    ];
    const next = nextActive(event.key, items.indexOf(event.target as HTMLElement), items.length);
    if (next === null) return;
    event.preventDefault();
    items[next]?.focus();
  };

  return (
    <div role="menu" aria-label="Block options" onKeyDown={onKeyDown}>
      {question && (
        <button
          type="button"
          role="menuitemcheckbox"
          aria-checked={question.required}
          className="menu__item"
          onClick={on.onRequired}
        >
          <Asterisk className="icon" aria-hidden />
          Required
          <span className="switch switch--small menu__switch" aria-checked={question.required}>
            <span className="switch__track" />
          </span>
        </button>
      )}
      {currentItem && currentItem.id !== "divider" && currentItem.id !== "image" && (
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
          {MENU_ITEMS.filter((item) => item.id !== "divider" && item.id !== "image").map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitemradio"
              aria-checked={item === currentItem}
              className="menu__item"
              onClick={() => on.onTurnInto(item)}
            >
              <item.icon className="icon" aria-hidden />
              {item.label}
              {item === currentItem && <Check className="icon" aria-hidden />}
            </button>
          ))}
        </div>
      )}
      {question && canDecide(question.kind) && (
        <button type="button" role="menuitem" className="menu__item" onClick={on.onFollowUp}>
          <CornerDownRight className="icon" aria-hidden />
          Add a follow-up question
        </button>
      )}
      {currentItem?.id !== "divider" && (
        <button type="button" role="menuitem" className="menu__item" onClick={on.onCondition}>
          <Split className="icon" aria-hidden />
          {hasCondition ? "Change condition" : "Show only if…"}
        </button>
      )}
      {(question || currentItem?.id === "image") && (
        <button type="button" role="menuitem" className="menu__item" onClick={on.onPicture}>
          <ImageIcon className="icon" aria-hidden />
          {question && !question.image_id ? "Add a picture" : "Change picture"}
        </button>
      )}
      {question?.image_id && (
        <button type="button" role="menuitem" className="menu__item" onClick={on.onRemovePicture}>
          <ImageOff className="icon" aria-hidden />
          Remove picture
        </button>
      )}
      <div className="menu__line" />
      <div className="menu__pair">
        <button
          type="button"
          role="menuitem"
          className="menu__item"
          disabled={!canMoveUp}
          onClick={() => on.onMove(-1)}
        >
          <ArrowUp className="icon" aria-hidden />
          Move up
        </button>
        <button
          type="button"
          role="menuitem"
          className="menu__item"
          disabled={!canMoveDown}
          onClick={() => on.onMove(1)}
        >
          <ArrowDown className="icon" aria-hidden />
          Move down
        </button>
      </div>
      <button type="button" role="menuitem" className="menu__item" onClick={on.onDuplicate}>
        <Copy className="icon" aria-hidden />
        Duplicate
      </button>
      <div className="menu__line" />
      <button type="button" role="menuitem" className="menu__item menu__item--danger" onClick={on.onDelete}>
        <Trash2 className="icon" aria-hidden />
        Delete
      </button>
    </div>
  );
}
