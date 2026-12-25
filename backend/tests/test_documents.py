import copy

import pytest

from config.errors import ApiError
from forms.documents import check_publishable, clean_document, list_questions
from tests.conftest import document, question


def paragraph(*content):
    return {"type": "paragraph", "content": list(content)}


def text(value, *marks):
    return {"type": "text", "text": value, **({"marks": list(marks)} if marks else {})}


def link(href):
    return {"type": "link", "attrs": {"href": href}}


def test_valid_document_is_unchanged():
    doc = document(
        {"type": "heading", "attrs": {"level": 2}, "content": [text("Hello")]},
        paragraph(text("Read "), text("this", {"type": "bold"}, link("https://example.com"))),
        paragraph(text("One"), {"type": "hardBreak"}, text("Two")),
        {"type": "paragraph"},
        {"type": "horizontalRule"},
        question(placeholder="Jo"),
        question("checkboxes", labels=["A", "B"], required=False),
    )
    assert clean_document(doc) == doc


def test_documents_from_before_the_new_question_types_are_unchanged():
    """Otherwise a form published earlier would suddenly report unpublished changes."""
    ids = [f"3f2b1c4d-0000-4000-8000-00000000000{n}" for n in range(7)]
    kinds = ["short_text", "long_text", "single_choice", "checkboxes", "number", "email", "date"]
    typed = {"short_text", "long_text", "number", "email"}
    choices = {"single_choice", "checkboxes"}
    old = {
        "type": "doc",
        "content": [
            {
                "type": "question",
                "attrs": {
                    "id": question_id,
                    "kind": kind,
                    "required": True,
                    "placeholder": "Type here" if kind in typed else "",
                    "options": [{"id": "a", "label": "A"}] if kind in choices else [],
                },
                "content": [{"type": "text", "text": "Title"}],
            }
            for question_id, kind in zip(ids, kinds, strict=True)
        ],
    }
    assert clean_document(old) == old
    # The editor may send the new attributes with every question.
    sent = copy.deepcopy(old)
    for block in sent["content"]:
        block["attrs"].update(low_label="", high_label=None)
    assert clean_document(sent) == old


def test_new_question_types():
    doc = document(
        question("dropdown", labels=["A", "B"]),
        question("rating"),
        question("scale"),
        question("scale", low_label="Never", high_label="x" * 60),
    )
    assert clean_document(doc) == doc


@pytest.mark.parametrize("blank", ["", "  ", None])
def test_blank_scale_labels_are_left_out(blank):
    sent = question("scale", low_label=blank, high_label="Always")
    [saved] = clean_document(document(sent))["content"]
    assert "low_label" not in saved["attrs"]
    assert saved["attrs"]["high_label"] == "Always"


@pytest.mark.parametrize("kind", ["short_text", "number", "dropdown", "rating"])
def test_scale_labels_are_dropped_for_other_kinds(kind):
    plain = question(kind)
    sent = copy.deepcopy(plain)
    sent["attrs"].update(low_label="x" * 61, high_label=5)
    assert clean_document(document(sent)) == document(plain)


@pytest.mark.parametrize("kind", ["rating", "scale"])
def test_steps_have_no_placeholder_or_options(kind):
    plain = question(kind)
    sent = copy.deepcopy(plain)
    sent["attrs"].update(placeholder="x", options=[{"id": "o1", "label": "x"}])
    assert clean_document(document(sent)) == document(plain)


def test_drafts_may_be_incomplete():
    doc = document(question(title=""), question("single_choice", labels=["", ""]))
    assert clean_document(doc) == doc
    assert clean_document(document()) == document()


def test_unknown_attributes_are_dropped():
    marked = text("Hi", {"type": "link", "attrs": {"href": "mailto:a@b.co", "onclick": "x"}})
    dirty_question = question("date", placeholder="ignored", color="red")
    dirty_question["attrs"]["options"] = [{"id": "o1", "label": "ignored"}]
    dirty_question["content"] = [text("When?", {"type": "bold"}), text("")]
    doc = clean_document(
        {
            **document(
                {**paragraph({**marked, "style": "x"}), "attrs": {"class": "x"}}, dirty_question
            ),
            "extra": 1,
        }
    )
    assert doc == document(
        paragraph(text("Hi", link("mailto:a@b.co"))),
        question("date", title="When?", id=dirty_question["attrs"]["id"]),
    )


@pytest.mark.parametrize(
    "bad",
    [
        None,
        [],
        {"type": "paragraph"},
        {"type": "doc", "content": "text"},
        {"type": "doc", "content": ["text"]},
        document({"type": "image", "attrs": {"src": "x"}}),
        document({"type": ["paragraph"]}),
        document({"type": "heading", "attrs": {"level": 4}}),
        document({"type": "heading", "attrs": {"level": True}}),
        document(paragraph(text("x", {"type": "code"}))),
        document(paragraph(text("x", {"type": "bold"}, {"type": "textStyle"}))),
        document(paragraph({"type": "text"})),
        document(paragraph(question())),
        document({**question(), "content": [{"type": "hardBreak"}]}),
        document(question("file")),
        document(question(["date"])),
        document(question(id="1")),
        document(question(id=None)),
        document(question(required="yes")),
        document(question("checkboxes", options=[{"id": "", "label": "A"}])),
        document(question("checkboxes", options=[{"id": "o1", "label": 5}])),
        document(question("checkboxes", options=[{"id": "o1", "label": "A"}] * 2)),
        document(question("checkboxes", labels=["A"] * 51)),
        document(question("dropdown", labels=["A"] * 51)),
        document(question("scale", low_label="x" * 61)),
        document(question("scale", high_label=5)),
        document(*[question() for _ in range(101)]),
        document(paragraph(text("é" * 140_000))),
    ],
)
def test_invalid_documents(bad):
    with pytest.raises(ApiError) as error:
        clean_document(bad)
    assert (error.value.status_code, error.value.code) == (422, "invalid_document")


@pytest.mark.parametrize(
    "href",
    [
        "javascript:alert(1)",
        " javascript:alert(1)",
        "java\nscript:alert(1)",
        "JAVASCRIPT:alert(1)",
        "data:text/html,x",
        "//example.com",
        "/relative",
        "https://",
        "",
        None,
        5,
    ],
)
def test_unsafe_links(href):
    with pytest.raises(ApiError):
        clean_document(document(paragraph(text("x", link(href)))))


def test_limits_are_inclusive():
    clean_document(document(*[question() for _ in range(100)]))
    clean_document(document(question("checkboxes", labels=["A"] * 50)))


def publish_errors(*blocks):
    with pytest.raises(ApiError) as error:
        check_publishable(list_questions(document(*blocks)))
    assert (error.value.status_code, error.value.code) == (422, "invalid_form")
    return error.value.errors


def test_publishing_needs_a_question():
    assert publish_errors(paragraph(text("Hello"))) is None


@pytest.mark.parametrize(
    "bad",
    [
        question(title=""),
        question(title="   "),
        question("single_choice"),
        question("checkboxes", labels=["A", " "]),
        question("checkboxes", labels=["A", "B", "A "]),
        question("dropdown"),
        question("dropdown", labels=["A", " "]),
        question("dropdown", labels=["A", "A"]),
    ],
)
def test_incomplete_questions_cannot_be_published(bad):
    assert list(publish_errors(question(), bad)) == [bad["attrs"]["id"]]


def test_repeated_question_ids_cannot_be_published():
    first = question()
    assert list(publish_errors(first, question(id=first["attrs"]["id"]))) == [first["attrs"]["id"]]
