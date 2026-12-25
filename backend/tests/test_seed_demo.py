import pytest
from django.core.management import call_command

from accounts.models import User
from forms.answers import check_answers
from forms.demo import SAMPLE_FORMS
from forms.design import clean_design
from forms.documents import clean_document, list_questions
from forms.models import Form
from tests.conftest import PASSWORD

pytestmark = pytest.mark.django_db


@pytest.fixture
def demo_env(monkeypatch, settings):
    settings.DEMO_EMAIL = "demo@example.com"
    monkeypatch.setenv("DEMO_PASSWORD", PASSWORD)


@pytest.mark.parametrize("sample", SAMPLE_FORMS, ids=lambda sample: sample.key)
def test_sample_content_is_valid(sample):
    doc = sample.document()
    assert clean_document(doc) == doc
    assert clean_design(sample.design) == sample.design
    for _, answers in sample.responses:
        stored = sample.answers(answers)
        assert check_answers(list_questions(doc), stored) == (stored, {})


def test_skips_without_settings(monkeypatch, capsys, settings):
    settings.DEMO_EMAIL = ""
    monkeypatch.delenv("DEMO_PASSWORD", raising=False)
    call_command("seed_demo")
    assert "Skipping" in capsys.readouterr().out
    assert not User.objects.exists()


def test_creates_an_account_that_can_log_in(demo_env, visitor):
    call_command("seed_demo")
    data = {"email": "demo@example.com", "password": PASSWORD}
    assert visitor.send("POST", "/auth/login", data).status_code == 200
    items = visitor.send("GET", "/forms").json()["items"]
    names = ("title", "status", "response_count", "new_response_count")
    assert [tuple(item[name] for name in names) for item in items] == [
        ("Pottery workshop feedback", "published", 14, 3),
        ("Glaze order", "draft", 0, 0),
        ("Summer open day RSVP", "closed", 5, 0),
    ]
    for item in items:
        assert visitor.send("GET", f"/forms/{item['id']}/responses").status_code == 200


def test_samples_show_the_new_features(demo_env):
    call_command("seed_demo")
    pottery = Form.objects.get(title="Pottery workshop feedback")
    questions = pottery.current_version.questions
    assert [item["kind"] for item in questions[:3]] == ["short_text", "email", "rating"]
    rating_id = questions[2]["id"]
    ratings = [submission.answers[rating_id] for submission in pottery.submissions.all()]
    assert len(ratings) == 14 and len(set(ratings)) > 2

    wrong, enjoyed = questions[3:5]
    assert (wrong["title"], wrong["required"]) == ("What went wrong?", False)
    assert wrong["show_if"] == {"question_id": rating_id, "any_of": ["1", "2", "3"]}
    assert (enjoyed["title"], enjoyed["required"]) == ("What did you enjoy most?", False)
    assert enjoyed["show_if"] == {"question_id": rating_id, "any_of": ["4", "5"]}
    for question in (wrong, enjoyed):
        assert any(question["id"] in item.answers for item in pottery.submissions.all())

    rsvp = Form.objects.get(title="Summer open day RSVP")
    assert rsvp.current_version.design == rsvp.design
    assert rsvp.design["layout"] == "steps"
    for name in ("accent", "background"):
        assert rsvp.design[name] != pottery.design[name]


def test_second_run_keeps_edits_and_restores_missing_forms(demo_env):
    call_command("seed_demo")
    Form.objects.filter(title="Pottery workshop feedback").update(title="Edited", revision=9)
    Form.objects.get(title="Glaze order").delete()
    before = set(Form.objects.values_list("id", "public_id", "title", "revision"))

    call_command("seed_demo")
    after = set(Form.objects.values_list("id", "public_id", "title", "revision"))
    assert before < after
    assert {title for _, _, title, _ in after - before} == {"Glaze order"}
    assert User.objects.count() == 1

    call_command("seed_demo")
    assert set(Form.objects.values_list("id", "public_id", "title", "revision")) == after


def test_updates_the_password_when_it_changes(demo_env, monkeypatch):
    call_command("seed_demo")
    monkeypatch.setenv("DEMO_PASSWORD", "another-password-7")
    call_command("seed_demo")
    assert User.objects.get().check_password("another-password-7")
