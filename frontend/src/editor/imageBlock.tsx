import { mergeAttributes, Node } from "@tiptap/core";
import { type NodeViewProps, NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react";
import { Picture } from "../images/Picture";
import { BlockInput } from "./BlockInput";

const isId = (value: string | null) => /^[0-9a-f-]{36}$/.test(value ?? "");

export const ImageBlock = Node.create({
  name: "image",
  group: "block",
  atom: true,

  addAttributes() {
    return { image_id: { default: "", rendered: false }, alt: { default: "", rendered: false } };
  },
  parseHTML() {
    return [
      {
        tag: "div[data-image]",
        getAttrs: (element) => {
          const image_id = element.getAttribute("data-image");
          return isId(image_id) ? { image_id, alt: element.getAttribute("data-alt") ?? "" } : false;
        },
      },
    ];
  },
  renderHTML({ node, HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-image": node.attrs.image_id, "data-alt": node.attrs.alt })];
  },
  addNodeView() {
    return ReactNodeViewRenderer(ImageView);
  },
});

function ImageView({ node, updateAttributes, selected }: NodeViewProps) {
  return (
    <NodeViewWrapper className={`block block--image ${selected ? "is-picked" : ""}`}>
      <Picture id={node.attrs.image_id} alt={node.attrs.alt} />
      <PictureDescription value={node.attrs.alt} onValue={(alt) => updateAttributes({ alt })} />
    </NodeViewWrapper>
  );
}

export function PictureDescription({ value, onValue }: { value: string; onValue: (value: string) => void }) {
  return (
    <BlockInput
      className="picture__description"
      value={value}
      maxLength={300}
      placeholder="Describe the picture for people who can't see it"
      aria-label="Picture description"
      onValue={onValue}
    />
  );
}
