import uuid

from forms.models import Submission
from tests.conftest import DEFAULT_DESIGN, ApiClient, FormHelper, document, question


def test_open_form(form):
    name = question()
    version_id = form.publish(name, title="Feedback")
    assert form.public() == {
        "status": "open",
        "version_id": version_id,
        "title": "Feedback",
        "doc": document(name),
        "design": DEFAULT_DESIGN,
    }


def test_drafts_and_unknown_forms_are_missing(form):
    for public_id in (form.public_id, "nothing"):
        path = f"/public/forms/{public_id}"
        assert ApiClient().send("GET", path).status_code == 404
        assert ApiClient().send("POST", f"{path}/submissions", {}).status_code == 404


def test_closed_form(form):
    version_id = form.publish(question(required=False), title="Feedback")
    form.set_open(False)
    assert form.public() == {"status": "closed", "title": "Feedback", "design": DEFAULT_DESIGN}
    response = form.submit(version_id, {})
    assert response.status_code == 410
    assert response.json()["code"] == "form_closed"
    assert not Submission.objects.exists()


def test_submit(form):
    name, color = question(), question("single_choice", "Color", ["Red", "Green"])
    name_id, color_id = name["attrs"]["id"], color["attrs"]["id"]
    version_id = form.publish(name, color)

    response = form.submit(version_id, {name_id: " Ana ", "unknown": "x"})
    assert response.status_code == 422
    assert response.json()["code"] == "invalid_answers"
    assert response.json()["errors"] == {color_id: "Please select an option."}

    response = form.submit(version_id, {name_id: " Ana ", color_id: "o2", "unknown": "x"})
    assert (response.status_code, response.json()) == (201, {"ok": True})
    submission = Submission.objects.get()
    assert submission.answers == {name_id: "Ana", color_id: "o2"}
    assert str(submission.version_id) == version_id


def test_a_logged_in_owner_needs_no_csrf_token(form):
    version_id = form.publish(question(required=False))
    client = ApiClient(enforce_csrf_checks=True)
    client.force_login(form.client.user)
    assert form.submit(version_id, {}, client=client).status_code == 201


def test_an_old_version_can_still_be_answered(form):
    old, new = question(title="Old"), question(title="New")
    old_version = form.publish(old)
    new_version = form.publish(new)

    assert form.submit(old_version, {old["attrs"]["id"]: "x"}).status_code == 201
    assert form.submit(new_version, {old["attrs"]["id"]: "x"}).status_code == 422
    assert str(Submission.objects.get().version_id) == old_version


def test_the_version_must_belong_to_the_form(form, owner):
    form.publish(question(required=False))
    other_version = FormHelper(owner).publish(question(required=False))
    for version_id in (other_version, str(uuid.uuid4()), "x", None, 5):
        response = form.submit(version_id, {})
        assert response.status_code == 422
        assert response.json()["code"] == "invalid_answers"
    assert not Submission.objects.exists()


def test_the_same_token_is_saved_once(form):
    version_id = form.publish(question(required=False))
    token = str(uuid.uuid4())
    assert form.submit(version_id, {}, token=token).status_code == 201
    response = form.submit(version_id, {}, token=token)
    assert (response.status_code, response.json()) == (200, {"ok": True})

    form.set_open(False)
    assert form.submit(version_id, {}, token=token).status_code == 200
    assert Submission.objects.count() == 1


def test_bad_requests(form):
    version_id = form.publish(question(required=False))
    assert form.submit(version_id, {}, token="x").status_code == 400
    assert form.submit(version_id, {}, token=None).status_code == 400
    assert form.submit(version_id, []).status_code == 422


def test_trap_field(form):
    version_id = form.publish(question())
    response = form.submit(version_id, {}, website="https://spam.example")
    assert (response.status_code, response.json()) == (201, {"ok": True})
    assert not Submission.objects.exists()
