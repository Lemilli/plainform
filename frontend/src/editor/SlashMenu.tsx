import { Extension } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import Suggestion, { exitSuggestion, type SuggestionProps } from "@tiptap/suggestion";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Popover } from "../ui/Popover";
import { InsertList, nextActive } from "./InsertList";
import { bestMatch, filterItems, type MenuItem } from "./kinds";
import { insertItemFromSlash } from "./pictures";

const key = new PluginKey("slashMenu");
type Props = SuggestionProps<MenuItem, MenuItem>;

/** Connects the Tiptap plugin, which owns the keyboard, to the React menu. */
export class SlashStore {
  props: Props | null = null;
  onKey: (event: KeyboardEvent) => boolean = () => false;
  private listeners = new Set<() => void>();

  set(props: Props | null) {
    this.props = props;
    this.listeners.forEach((listener) => listener());
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  get = () => this.props;
}

export const SlashCommands = Extension.create<{ store: SlashStore }>({
  name: "slashCommands",
  addOptions: () => ({ store: new SlashStore() }),

  addProseMirrorPlugins() {
    const { store } = this.options;
    return [
      Suggestion<MenuItem, MenuItem>({
        editor: this.editor,
        pluginKey: key,
        char: "/",
        allowSpaces: true,
        allow: ({ state, range }) => {
          const { name } = state.doc.resolve(range.from).parent.type;
          return name === "paragraph" || name === "heading";
        },
        items: ({ query }) => filterItems(query),
        command: ({ editor, range, props }) => insertItemFromSlash(editor, range, props),
        render: () => ({
          onStart: (props) => store.set(props),
          onUpdate: (props) => store.set(props),
          onExit: () => store.set(null),
          onKeyDown: ({ event }) => store.onKey(event),
        }),
      }),
    ];
  },
});

export function SlashMenu({ store }: { store: SlashStore }) {
  const props = useSyncExternalStore(store.subscribe, store.get);
  if (!props?.items.length) {
    store.onKey = () => false;
    return null;
  }
  // A new query starts from the first match again.
  return <OpenMenu key={props.query} props={props} store={store} />;
}

function OpenMenu({ props, store }: { props: Props; store: SlashStore }) {
  const { items, clientRect, editor, query } = props;
  const [active, setActive] = useState(() => bestMatch(items, query));
  const anchor = useMemo(
    () => ({
      getBoundingClientRect: () => clientRect?.() ?? new DOMRect(),
      contextElement: editor.view.dom,
    }),
    [clientRect, editor],
  );

  store.onKey = (event) => {
    const next = nextActive(event.key, active, items.length);
    if (next !== null) {
      setActive(next);
      return true;
    }
    if (event.key === "Enter" || event.key === "Tab") {
      props.command(items[active]!);
      return true;
    }
    return false;
  };

  return (
    <Popover className="menu" anchor={anchor} onClose={() => exitSuggestion(editor.view, key)}>
      <InsertList
        label="Insert a block"
        items={items}
        query={query}
        active={active}
        onActive={setActive}
        onSelect={(item) => props.command(item)}
      />
    </Popover>
  );
}
