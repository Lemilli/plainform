import uuid

import pytest

from forms.models import Form, Submission
from tests.conftest import DEFAULT_DESIGN, FormHelper, document, question


def test_new_form(owner):
    response = owner.send("POST", "/forms")
    assert response.status_code == 201
    body = response.json()
    assert body.pop("id") and body.pop("public_id") and body.pop("updated_at")
    assert body == {
        "title": "",
        "status": "draft",
        "response_count": 0,
        "new_response_count": 0,
        "draft_doc": {"type": "doc", "content": [{"type": "paragraph"}]},
        "design": DEFAULT_DESIGN,
        "revision": 1,
        "has_unpublished_changes": False,
        "published_at": None,
    }


def test_list_shows_own_forms_with_the_last_edited_first(owner, stranger):
    first, second = FormHelper(owner), FormHelper(owner)
    FormHelper(stranger)
    version_id = first.publish(question(required=False), title="First")
    first.submit(version_id, {})
    first.submit(version_id, {})

    items = owner.send("GET", "/forms").json()["items"]
    assert [item["id"] for item in items] == [first.id, second.id]
    assert set(items[0]) == {
        "id", "title", "status", "public_id", "response_count", "new_response_count",
        "updated_at",
    }  # fmt: skip
    assert (items[0]["title"], items[0]["status"], items[0]["response_count"]) == (
        "First",
        "published",
        2,
    )
    assert (items[1]["status"], items[1]["response_count"]) == ("draft", 0)


def test_list_does_not_query_per_form(owner, django_assert_num_queries):
    for _ in range(4):
        FormHelper(owner).publish(question())
    with django_assert_num_queries(3):  # session, user, forms
        owner.send("GET", "/forms")


def test_save_draft(form):
    name = question()
    result = form.save(name, title="Workshop")
    assert set(result) == {"revision", "updated_at", "has_unpublished_changes"}
    assert result["revision"] == 2

    body = form.client.send("GET", f"/forms/{form.id}").json()
    assert (body["title"], body["draft_doc"], body["revision"]) == ("Workshop", document(name), 2)
    assert body["updated_at"] == result["updated_at"]

    data = {"revision": 2, "title": "Only the title"}
    assert form.client.send("PATCH", f"/forms/{form.id}", data).status_code == 200
    body = form.client.send("GET", f"/forms/{form.id}").json()
    assert (body["title"], body["draft_doc"]) == ("Only the title", document(name))


def test_stale_save_changes_nothing(form):
    form.save(question(), title="Newer")
    data = {"revision": 1, "title": "Older"}
    response = form.client.send("PATCH", f"/forms/{form.id}", data)
    assert response.status_code == 409
    assert response.json()["code"] == "stale_revision"
    body = form.client.send("GET", f"/forms/{form.id}").json()
    assert (body["title"], body["revision"]) == ("Newer", 2)


@pytest.mark.parametrize(
    "change", [{"title": "a" * 201}, {"title": None}, {"draft_doc": {"type": "x"}}]
)
def test_invalid_save(form, change):
    response = form.client.send("PATCH", f"/forms/{form.id}", {"revision": 1, **change})
    assert response.status_code == 422
    assert response.json()["code"] == "invalid_document"


@pytest.mark.parametrize("revision", [None, "1", True, 1.0])
def test_revision_must_be_a_number(form, revision):
    for method, path in (("PATCH", ""), ("POST", "/publish")):
        response = form.client.send(method, f"/forms/{form.id}{path}", {"revision": revision})
        assert response.status_code == 400
        assert response.json()["code"] == "invalid_request"


def test_publish_and_republish(form):
    name = question()
    first = form.publish(name, title="One")
    body = form.client.send("GET", f"/forms/{form.id}").json()
    assert (body["status"], body["has_unpublished_changes"]) == ("published", False)
    assert body["published_at"]

    assert form.save(name, title="Two")["has_unpublished_changes"] is True
    assert form.public()["title"] == "One"
    assert form.save(name, title="One")["has_unpublished_changes"] is False
    assert form.save(name, question(), title="One")["has_unpublished_changes"] is True

    second = form.publish(name, title="Two")
    assert second != first
    assert form.public()["title"] == "Two"
    versions = Form.objects.get(id=form.id).versions.order_by("number")
    assert list(versions.values_list("number", "title")) == [(1, "One"), (2, "Two")]


def test_publish_checks(form):
    form.save({"type": "paragraph"})
    path = f"/forms/{form.id}/publish"
    response = form.client.send("POST", path, {"revision": form.revision})
    assert response.status_code == 422
    assert response.json()["code"] == "invalid_form"

    untitled = question(title="")
    form.save(question(), untitled)
    response = form.client.send("POST", path, {"revision": form.revision})
    assert response.status_code == 422
    assert list(response.json()["errors"]) == [untitled["attrs"]["id"]]
    assert not Form.objects.get(id=form.id).versions.exists()


def test_stale_publish(form):
    form.save(question())
    response = form.client.send("POST", f"/forms/{form.id}/publish", {"revision": 1})
    assert response.status_code == 409
    assert response.json()["code"] == "stale_revision"


def test_availability(form):
    response = form.set_open(False)
    assert response.status_code == 409
    assert response.json()["code"] == "not_published"

    form.publish(question())
    assert form.set_open(False).json()["status"] == "closed"
    form.save(question(title="New"))
    response = form.client.send("POST", f"/forms/{form.id}/publish", {"revision": form.revision})
    assert response.json()["status"] == "closed"
    assert form.set_open(True).json()["status"] == "published"
    assert form.set_open("yes").status_code == 400


def test_delete_also_deletes_responses(form):
    form.submit(form.publish(question(required=False)), {})
    assert Submission.objects.count() == 1
    assert form.client.send("DELETE", f"/forms/{form.id}").status_code == 204
    assert form.client.send("GET", f"/forms/{form.id}").status_code == 404
    assert not Form.objects.exists() and not Submission.objects.exists()


OWNER_ENDPOINTS = [
    ("GET", ""),
    ("PATCH", ""),
    ("DELETE", ""),
    ("POST", "/publish"),
    ("POST", "/availability"),
    ("POST", "/seen"),
    ("GET", "/responses"),
    ("GET", "/summary"),
    ("GET", "/responses.csv"),
    ("DELETE", "/responses/{response_id}"),
]


@pytest.mark.parametrize(("method", "path"), OWNER_ENDPOINTS)
def test_only_the_owner_has_access(form, stranger, visitor, method, path):
    form.submit(form.publish(question(required=False)), {})
    path = path.format(response_id=form.responses()["items"][0]["id"])
    data = None if method == "GET" else {"revision": form.revision, "title": "x", "is_open": False}

    response = stranger.send(method, f"/forms/{form.id}{path}", data)
    missing = stranger.send(method, f"/forms/{uuid.uuid4()}{path}", data)
    assert response.status_code == missing.status_code == 404
    assert response.json() == missing.json()

    response = visitor.send(method, f"/forms/{form.id}{path}", data)
    assert response.status_code == 401
    assert response.json()["code"] == "not_authenticated"

    saved = Form.objects.get(id=form.id)
    assert (saved.revision, saved.is_open, saved.submissions.count()) == (form.revision, True, 1)
    assert saved.responses_seen_at is None
