import importlib
from datetime import timedelta

from django.apps import apps
from django.utils import timezone

from forms.models import Form
from tests.conftest import FormHelper, question


def counts(form) -> tuple[int, int]:
    detail = form.client.send("GET", f"/forms/{form.id}").json()
    items = form.client.send("GET", "/forms").json()["items"]
    [listed] = [item for item in items if item["id"] == form.id]
    result = detail["response_count"], detail["new_response_count"]
    assert (listed["response_count"], listed["new_response_count"]) == result
    return result


def see(form):
    response = form.client.send("POST", f"/forms/{form.id}/seen")
    assert (response.status_code, response.content) == (204, b"")


def answer(form, version_id, times):
    for _ in range(times):
        assert form.submit(version_id, {}).status_code == 201


def test_new_seen_and_deleted_responses(form):
    assert counts(form) == (0, 0)
    version_id = form.publish(question(required=False))
    answer(form, version_id, 3)
    assert counts(form) == (3, 3)
    see(form)
    assert counts(form) == (3, 0)
    answer(form, version_id, 2)
    assert counts(form) == (5, 2)

    newest, _, oldest = [item["id"] for item in form.responses()["items"]][::2]
    form.client.send("DELETE", f"/forms/{form.id}/responses/{newest}")
    assert counts(form) == (4, 1)
    form.client.send("DELETE", f"/forms/{form.id}/responses/{oldest}")
    assert counts(form) == (3, 1)
    see(form)
    see(form)
    assert counts(form) == (3, 0)


def test_forms_are_counted_separately(owner):
    first, second, empty = (FormHelper(owner) for _ in range(3))
    for form, times in ((first, 2), (second, 3)):
        answer(form, form.publish(question(required=False)), times)
    see(first)
    assert (counts(first), counts(second), counts(empty)) == ((2, 0), (3, 3), (0, 0))


def test_seeing_responses_is_not_an_edit(form):
    form.publish(question())
    before = form.client.send("GET", f"/forms/{form.id}").json()
    see(form)
    assert form.client.send("GET", f"/forms/{form.id}").json() == before


def test_the_migration_marks_current_responses_as_seen(form):
    answer(form, form.publish(question(required=False)), 2)
    Form.objects.update(updated_at=timezone.now() - timedelta(days=3))
    migration = importlib.import_module("forms.migrations.0003_images_and_new_responses")
    migration.mark_current_responses_as_seen(apps, None)
    assert counts(form) == (2, 0)
