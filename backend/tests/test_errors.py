import pytest

from tests.conftest import document, question


def assert_error(response, status, code):
    assert response.status_code == status
    assert response["Content-Type"] == "application/json"
    assert response.json()["code"] == code
    assert response.json()["message"]


def test_logged_out(visitor):
    assert_error(visitor.send("GET", "/forms"), 401, "not_authenticated")


def test_unknown_path_and_method(owner):
    assert_error(owner.send("GET", "/nothing-here"), 404, "not_found")
    assert_error(owner.send("POST", "/nothing-here"), 404, "not_found")
    assert_error(owner.send("GET", "/forms/not-a-uuid"), 404, "not_found")
    assert_error(owner.send("PUT", "/forms"), 405, "method_not_allowed")


@pytest.mark.parametrize(
    "body", ["{", "[]", '"text"', '{"a": NaN}', "[" * 9000 + "]" * 9000, b"\xff"]
)
def test_malformed_json(owner, form, body):
    response = owner.generic(
        "PATCH", f"/api/forms/{form.id}", body, content_type="application/json"
    )
    assert_error(response, 400, "invalid_json")


def test_other_content_types(owner, form):
    response = owner.generic("PATCH", f"/api/forms/{form.id}", "a=1", content_type="text/plain")
    assert_error(response, 415, "unsupported_media_type")


def test_body_limits(owner, form):
    version_id = form.publish(question())
    response = form.submit(version_id, {"x": "a" * 100 * 1024})
    assert_error(response, 413, "too_large")

    huge = document({"type": "paragraph", "content": [{"type": "text", "text": "a" * 300_000}]})
    response = owner.send("PATCH", f"/forms/{form.id}", {"revision": 1, "draft_doc": huge})
    assert_error(response, 413, "too_large")


def test_characters_the_database_cannot_store_are_removed(form):
    result = form.save(question(title="Na\x00me\ud800"), title="A\x00B\udfff")
    assert result["revision"] == 2
    body = form.client.send("GET", f"/forms/{form.id}").json()
    assert body["title"] == "AB"
    assert body["draft_doc"]["content"][0]["content"][0]["text"] == "Name"
