import { autoUpdate, computePosition, flip, offset, type Placement, shift, size } from "@floating-ui/dom";
import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

export type Anchor = { getBoundingClientRect: () => DOMRect; contextElement?: Element };

type Props = {
  anchor: Anchor;
  placement?: Placement;
  onClose: () => void;
  className?: string;
  /** Moves focus to the first button on open. */
  takeFocus?: boolean;
  children: ReactNode;
};

/** A floating panel. Closes on Escape and on a press outside of it. */
export function Popover({ anchor, placement = "bottom-start", onClose, className = "", takeFocus, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useLayoutEffect(() => {
    const panel = ref.current!;
    const place = () =>
      computePosition(anchor, panel, {
        strategy: "fixed",
        placement,
        middleware: [
          offset(8),
          flip({ padding: 8 }),
          shift({ padding: 8, crossAxis: true }),
          size({
            padding: 8,
            apply: ({ availableHeight }) => {
              panel.style.maxHeight = `${Math.min(availableHeight, 360)}px`;
            },
          }),
        ],
      }).then(({ x, y }) => Object.assign(panel.style, { left: `${x}px`, top: `${y}px` }));
    return autoUpdate(anchor, panel, place);
  }, [anchor, placement]);

  useEffect(() => {
    if (takeFocus) ref.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [takeFocus]);
  useEffect(
    () => () => {
      // Back to the button that opened this, unless an action has already moved the focus.
      const lost = !document.activeElement || document.activeElement === document.body;
      if (lost && anchor instanceof HTMLElement) anchor.focus({ preventScroll: true });
    },
    [anchor],
  );

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      const inAnchor = anchor instanceof Element && anchor.contains(target);
      if (!ref.current?.contains(target) && !inAnchor) close.current();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close.current();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [anchor]);

  return createPortal(
    <div ref={ref} className={`popover ${className}`}>
      {children}
    </div>,
    document.body,
  );
}
