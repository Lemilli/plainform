import { createElement, Fragment, type ReactNode } from "react";
import type { Block, Inline } from "../api/types";
import { Picture } from "../images/Picture";

export type TextBlockData = Exclude<Block, { type: "question" }>;

export function TextBlock({ block }: { block: TextBlockData }) {
  if (block.type === "horizontalRule") {
    return (
      <div className="block block--divider">
        <hr className="divider" />
      </div>
    );
  }
  if (block.type === "image") {
    return (
      <div className="block block--image">
        <Picture id={block.attrs.image_id} alt={block.attrs.alt} />
      </div>
    );
  }
  const content = block.content?.length ? block.content.map((part, i) => <InlineText key={i} part={part} />) : <br />;
  return block.type === "heading" ? (
    <div className="block block--heading">
      {/* The form title is the only h1 on the page. */}
      {createElement(`h${block.attrs.level + 1}`, { className: `heading-${block.attrs.level}` }, content)}
    </div>
  ) : (
    <div className="block block--text">
      <p className="text">{content}</p>
    </div>
  );
}

function InlineText({ part }: { part: Inline }) {
  if (part.type === "hardBreak") return <br />;
  return (part.marks ?? []).reduce<ReactNode>(
    (text, mark) => {
      switch (mark.type) {
        case "bold":
          return <strong>{text}</strong>;
        case "italic":
          return <em>{text}</em>;
        case "underline":
          return <u>{text}</u>;
        case "link":
          return /^(https?:|mailto:)/i.test(mark.attrs.href) ? (
            <a href={mark.attrs.href} target="_blank" rel="noopener noreferrer nofollow">
              {text}
            </a>
          ) : (
            text
          );
        default:
          return text;
      }
    },
    <Fragment>{part.text}</Fragment>,
  );
}
