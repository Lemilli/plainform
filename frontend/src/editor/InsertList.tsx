import { useEffect, useRef } from "react";
import type { MenuItem } from "./kinds";

type Props = {
  items: MenuItem[];
  query: string;
  active: number;
  onActive: (index: number) => void;
  onSelect: (item: MenuItem) => void;
  label: string;
};

/** The grouped block list, shared by the `/` menu and the `+` button. */
export function InsertList({ items, query, active, onActive, onSelect, label }: Props) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active]);

  return (
    <div role="listbox" aria-label={label} ref={list}>
      {(["Questions", "Text"] as const).map((group) => {
        const inGroup = items.filter((item) => item.group === group);
        if (!inGroup.length) return null;
        return (
          <div role="group" aria-label={group} key={group}>
            <p className="menu__group">{group}</p>
            {inGroup.map((item) => {
              const index = items.indexOf(item);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={index === active}
                  className="menu__item"
                  // Keeps the cursor in the document while choosing.
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseMove={() => index !== active && onActive(index)}
                  onClick={() => onSelect(item)}
                >
                  <item.icon className="icon" aria-hidden />
                  <Highlight text={item.label} query={query.trim()} />
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function Highlight({ text, query }: { text: string; query: string }) {
  const start = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (start < 0) return <span>{text}</span>;
  const end = start + query.length;
  return (
    <span>
      {text.slice(0, start)}
      <mark>{text.slice(start, end)}</mark>
      {text.slice(end)}
    </span>
  );
}

/** Moves the highlight with the arrow keys. Returns null for keys it does not handle. */
export function nextActive(key: string, active: number, count: number): number | null {
  if (count === 0) return null;
  if (key === "ArrowDown") return (active + 1) % count;
  if (key === "ArrowUp") return (active - 1 + count) % count;
  return null;
}
