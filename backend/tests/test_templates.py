"""Creating a form with content, which the interface does for templates."""

import pytest

from forms.models import Form
from tests.conftest import DEFAULT_DESIGN, NIGHT_DESIGN, document, question


def test_create_from_a_template(owner):
    doc = document(question("rating", "How was it?"))
    data = {"title": "Event feedback", "draft_doc": doc, "design": NIGHT_DESIGN}
    response = owner.send("POST", "/forms", data)
    assert response.status_code == 201
    body = response.json()
    assert body.items() >= {**data, "status": "draft", "revision": 1}.items()
    assert owner.send("GET", f"/forms/{body['id']}").json() == body

    path = f"/forms/{body['id']}/publish"
    assert owner.send("POST", path, {"revision": 1}).json()["status"] == "published"


def test_every_part_is_optional(owner):
    empty = {"type": "doc", "content": [{"type": "paragraph"}]}
    body = owner.send("POST", "/forms", {}).json()
    assert (body["title"], body["draft_doc"], body["design"]) == ("", empty, DEFAULT_DESIGN)
    body = owner.send("POST", "/forms", {"title": "Only a title"}).json()
    assert (body["title"], body["draft_doc"]) == ("Only a title", empty)


def test_the_document_is_cleaned(owner):
    dirty = question(color="red")
    body = owner.send("POST", "/forms", {"draft_doc": document(dirty)}).json()
    assert "color" not in body["draft_doc"]["content"][0]["attrs"]


def test_other_fields_are_ignored(owner, stranger):
    data = {"owner": str(stranger.user.id), "public_id": "mine", "revision": 9, "is_open": False}
    body = owner.send("POST", "/forms", data).json()
    assert (body["revision"], body["public_id"] == "mine") == (1, False)
    assert Form.objects.get().owner == owner.user


@pytest.mark.parametrize(
    ("bad", "code"),
    [
        ({"title": None}, "invalid_document"),
        ({"title": "a" * 201}, "invalid_document"),
        ({"draft_doc": None}, "invalid_document"),
        ({"draft_doc": {"type": "x"}}, "invalid_document"),
        ({"draft_doc": document(question("file"))}, "invalid_document"),
        ({"design": None}, "invalid_design"),
        ({"design": {**DEFAULT_DESIGN, "accent": "red"}}, "invalid_design"),
    ],
)
def test_bad_input_creates_nothing(owner, bad, code):
    response = owner.send("POST", "/forms", {"title": "Fine", **bad})
    assert (response.status_code, response.json()["code"]) == (422, code)
    assert not Form.objects.exists()


def test_the_body_limit_is_the_same_as_for_saving(owner):
    def paragraph(length):
        return {"type": "paragraph", "content": [{"type": "text", "text": "a" * length}]}

    assert (
        owner.send("POST", "/forms", {"draft_doc": document(paragraph(250_000))}).status_code == 201
    )
    response = owner.send("POST", "/forms", {"draft_doc": document(paragraph(300_000))})
    assert (response.status_code, response.json()["code"]) == (413, "too_large")


def test_login_is_needed(visitor):
    assert visitor.send("POST", "/forms", {"title": "x"}).status_code == 401
