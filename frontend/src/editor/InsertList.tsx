import { useEffect, useRef } from "react";
import type { MenuItem } from "./kinds";

type Props = {
  items: MenuItem[];
  active: number;
  onActive: (index: number) => void;
  onSelect: (item: MenuItem) => void;
  label: string;
};

/** The grouped block list, shared by the `/` menu, the `+` button and "Turn into". */
export function InsertList({ items, active, onActive, onSelect, label }: Props) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active]);

  return (
    <div className="menu" role="listbox" aria-label={label} ref={list}>
      {items.map((item, index) => {
        const Icon = item.icon;
        return (
          <div key={item.id}>
            {items[index - 1]?.group !== item.group && <div className="menu-group">{item.group}</div>}
            <button
              type="button"
              role="option"
              aria-selected={index === active}
              className="menu-item"
              // Keeps the cursor in the document while choosing.
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => index !== active && onActive(index)}
              onClick={() => onSelect(item)}
            >
              <Icon size={18} aria-hidden />
              {item.label}
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** Moves the highlight with the arrow keys. Returns null for keys it does not handle. */
export function nextActive(key: string, active: number, count: number): number | null {
  if (count === 0) return null;
  if (key === "ArrowDown") return (active + 1) % count;
  if (key === "ArrowUp") return (active - 1 + count) % count;
  return null;
}
