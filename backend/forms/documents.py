"""Checks and cleans form documents. Drafts may be incomplete, published forms may not."""

import json
import re
import uuid

from config.errors import ApiError

MAX_DOCUMENT_BYTES = 256 * 1024
MAX_QUESTIONS = 100
MAX_OPTIONS = 50
MAX_OPTION_ID_LENGTH = 64
MAX_SCALE_LABEL_LENGTH = 60

CHOICE_KINDS = {"single_choice", "checkboxes", "dropdown"}
PLACEHOLDER_KINDS = {"short_text", "long_text", "number", "email"}
KINDS = CHOICE_KINDS | PLACEHOLDER_KINDS | {"date", "rating", "scale"}
SIMPLE_MARKS = {"bold", "italic", "underline"}
ALLOWED_LINK = re.compile(r"(https?://|mailto:)\S", re.IGNORECASE)


def invalid(message: str) -> ApiError:
    return ApiError(422, "invalid_document", message)


def clean_document(raw) -> dict:
    """Returns the document with only the known attributes, or raises a 422 error."""
    if not isinstance(raw, dict) or raw.get("type") != "doc":
        raise invalid("This is not a form document.")
    blocks = [_clean_block(block) for block in _list(raw.get("content"))]
    if sum(block["type"] == "question" for block in blocks) > MAX_QUESTIONS:
        raise invalid(f"A form can have up to {MAX_QUESTIONS} questions.")
    doc = {"type": "doc", "content": blocks}
    size = len(json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode())
    if size > MAX_DOCUMENT_BYTES:
        raise invalid("This form is too large.")
    return doc


def _list(value) -> list[dict]:
    if value is None:
        return []
    if not isinstance(value, list) or not all(isinstance(item, dict) for item in value):
        raise invalid("The document has a broken list.")
    return value


def _attrs(node: dict) -> dict:
    attrs = node.get("attrs")
    return attrs if isinstance(attrs, dict) else {}


def _clean_block(block: dict) -> dict:
    kind = block.get("type")
    if kind == "horizontalRule":
        return {"type": "horizontalRule"}
    if kind == "paragraph":
        return _with_content({"type": "paragraph"}, _clean_inline(block))
    if kind == "heading":
        level = _attrs(block).get("level")
        if type(level) is not int or level not in (1, 2, 3):
            raise invalid("Headings must be level 1, 2 or 3.")
        return _with_content({"type": "heading", "attrs": {"level": level}}, _clean_inline(block))
    if kind == "question":
        return _clean_question(block)
    raise invalid("The document has a block type that is not allowed.")


def _with_content(block: dict, content: list[dict]) -> dict:
    return {**block, "content": content} if content else block


def _clean_inline(block: dict) -> list[dict]:
    content = []
    for node in _list(block.get("content")):
        if node.get("type") == "hardBreak":
            content.append({"type": "hardBreak"})
            continue
        text = _text(node)
        if not text:
            continue
        marks = {mark.get("type"): _clean_mark(mark) for mark in _list(node.get("marks"))}
        clean = {"type": "text", "text": text}
        content.append({**clean, "marks": list(marks.values())} if marks else clean)
    return content


def _text(node: dict) -> str:
    if node.get("type") != "text" or not isinstance(node.get("text"), str):
        raise invalid("The document has a text type that is not allowed.")
    return node["text"]


def _clean_mark(mark: dict) -> dict:
    kind = mark.get("type")
    if kind == "link":
        href = _attrs(mark).get("href")
        if not isinstance(href, str) or not ALLOWED_LINK.match(href):
            raise invalid("Links must start with http://, https:// or mailto:.")
        return {"type": "link", "attrs": {"href": href}}
    if isinstance(kind, str) and kind in SIMPLE_MARKS:
        return {"type": kind}
    raise invalid("The document has a text style that is not allowed.")


def _clean_question(block: dict) -> dict:
    attrs = _attrs(block)
    question_id = attrs.get("id")
    kind = attrs.get("kind")
    required = attrs.get("required", True)
    placeholder = attrs.get("placeholder", "")
    if not _is_uuid(question_id):
        raise invalid("A question has an invalid id.")
    if not isinstance(kind, str) or kind not in KINDS:
        raise invalid("A question has a type that is not allowed.")
    if not isinstance(required, bool) or not isinstance(placeholder, str):
        raise invalid("A question has invalid settings.")
    is_choice = kind in CHOICE_KINDS
    clean = {
        "type": "question",
        "attrs": {
            "id": question_id,
            "kind": kind,
            "required": required,
            "placeholder": placeholder if kind in PLACEHOLDER_KINDS else "",
            "options": _clean_options(attrs.get("options")) if is_choice else [],
            **(_clean_scale_labels(attrs) if kind == "scale" else {}),
        },
    }
    title = [{"type": "text", "text": _text(node)} for node in _list(block.get("content"))]
    return _with_content(clean, [node for node in title if node["text"]])


def _clean_scale_labels(attrs: dict) -> dict:
    """Leaves out blank labels, so that a missing and an empty label are the same document."""
    clean = {}
    for name in ("low_label", "high_label"):
        label = attrs.get(name)
        if label is None:
            continue
        if not isinstance(label, str):
            raise invalid("A scale has an invalid label.")
        if len(label) > MAX_SCALE_LABEL_LENGTH:
            raise invalid(f"Scale labels can have up to {MAX_SCALE_LABEL_LENGTH} characters.")
        if label.strip():
            clean[name] = label
    return clean


def _is_uuid(value) -> bool:
    try:
        return isinstance(value, str) and str(uuid.UUID(value)) == value
    except ValueError:
        return False


def _clean_options(raw) -> list[dict]:
    options = _list(raw)
    if len(options) > MAX_OPTIONS:
        raise invalid(f"A question can have up to {MAX_OPTIONS} options.")
    clean = []
    for option in options:
        option_id, label = option.get("id"), option.get("label")
        if not isinstance(option_id, str) or not 0 < len(option_id) <= MAX_OPTION_ID_LENGTH:
            raise invalid("An option has an invalid id.")
        if not isinstance(label, str):
            raise invalid("An option has an invalid label.")
        clean.append({"id": option_id, "label": label})
    if len({option["id"] for option in clean}) != len(clean):
        raise invalid("Two options of a question share an id.")
    return clean


def list_questions(doc: dict) -> list[dict]:
    """The flat question list stored with a version: what answers are checked against."""
    questions = []
    for block in doc["content"]:
        if block["type"] != "question":
            continue
        attrs = block["attrs"]
        questions.append(
            {
                "id": attrs["id"],
                "kind": attrs["kind"],
                "title": "".join(node["text"] for node in block.get("content", [])).strip(),
                "required": attrs["required"],
                "options": [
                    {"id": option["id"], "label": option["label"].strip()}
                    for option in attrs["options"]
                ],
            }
        )
    return questions


def check_publishable(questions: list[dict]) -> None:
    if not questions:
        raise ApiError(422, "invalid_form", "Add at least one question before publishing.")
    errors = {}
    seen = set()
    for question in questions:
        problem = _publish_problem(question)
        if question["id"] in seen:
            problem = "This question is a copy with the same id. Delete it and add it again."
        seen.add(question["id"])
        if problem:
            errors[question["id"]] = problem
    if errors:
        raise ApiError(422, "invalid_form", "Some questions need attention.", errors)


def _publish_problem(question: dict) -> str | None:
    if not question["title"]:
        return "Please add a title to this question."
    if question["kind"] not in CHOICE_KINDS:
        return None
    labels = [option["label"] for option in question["options"]]
    if not labels:
        return "Please add at least one option."
    if not all(labels):
        return "Please fill in or remove the blank options."
    if len(set(labels)) != len(labels):
        return "Please make every option different."
    return None
