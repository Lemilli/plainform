"""Questions, texts and pictures that are shown only after a certain answer."""

import csv
import io
import uuid

import pytest

from config.errors import ApiError
from forms.answers import check_answers
from forms.conditions import is_shown
from forms.documents import (
    BROKEN_OTHER_CONDITION,
    BROKEN_QUESTION_CONDITION,
    check_publishable,
    list_questions,
)
from forms.models import Submission
from tests.conftest import document, question

LABELS = ["Yes", "No"]


def id_of(block) -> str:
    return block["attrs"]["id"]


def after(source, *values) -> dict:
    return {"question_id": id_of(source), "any_of": list(values)}


def check(blocks, answers) -> tuple[dict, dict]:
    raw = {id_of(block): value for block, value in answers}
    return check_answers(list_questions(document(*blocks)), raw)


@pytest.mark.parametrize(
    ("kind", "values", "shows", "hides"),
    [
        ("single_choice", ["o1"], ["o1"], ["o2"]),
        ("dropdown", ["o1", "gone"], ["o1"], ["o2"]),
        ("checkboxes", ["o1"], [["o1"], ["o2", "o1"]], [["o2"], []]),
        ("rating", ["1", "2"], [1, 2, 2.0], [3, 5]),
        ("scale", ["0", "10"], [0, 0.0, 10], [1, 9]),
    ],
)
def test_each_usable_kind(kind, values, shows, hides):
    labels = LABELS if kind in ("single_choice", "dropdown", "checkboxes") else ()
    source = question(kind, labels=labels, required=False)
    why = question(show_if=after(source, *values))
    check_publishable(document(source, why))
    for value in shows:
        _, errors = check([source, why], [(source, value)])
        assert list(errors) == [id_of(why)], value
    for value in [*hides, None]:
        assert check([source, why], [(source, value)])[1] == {}, value


def test_no_condition_and_no_answer():
    assert is_shown(None, {}) is True
    assert is_shown({"question_id": "a", "any_of": ["None", ""]}, {}) is False


def test_answers_to_hidden_questions_are_dropped_unchecked():
    source = question("single_choice", labels=LABELS)
    why = question("email", show_if=after(source, "o1"))
    blocks = [source, why]
    for value in ("ana@example.com", "not an email", 5, ["x"]):
        assert check(blocks, [(source, "o2"), (why, value)]) == ({id_of(source): "o2"}, {})
    answers, errors = check(blocks, [(source, "o1"), (why, "not an email")])
    assert (answers, list(errors)) == ({id_of(source): "o1"}, [id_of(why)])


def test_a_hidden_source_hides_everything_that_follows_from_it():
    first = question("single_choice", labels=LABELS)
    second = question("rating", show_if=after(first, "o1"))
    third = question("checkboxes", labels=LABELS, show_if=after(second, "1"))
    fourth = question(show_if=after(third, "o2"))
    chain = [first, second, third, fourth]
    check_publishable(document(*chain))
    rest = [(second, 1), (third, ["o2"]), (fourth, "x")]

    answers, errors = check(chain, [(first, "o1"), *rest])
    assert (len(answers), errors) == (4, {})
    assert check(chain, [(first, "o2"), *rest]) == ({id_of(first): "o2"}, {})
    answers, errors = check(chain, [(first, "o1"), (second, 5), *rest[1:]])
    assert (answers, errors) == ({id_of(first): "o1", id_of(second): 5}, {})


def test_an_invalid_source_only_reports_itself():
    source = question("rating")
    why = question(show_if=after(source, "1"))
    for value in ("1", 6, True, None):
        assert check([source, why], [(source, value)]) == (
            {},
            {id_of(source): "Please choose a rating."},
        )


# Publishing


def publish_error(*blocks) -> ApiError:
    with pytest.raises(ApiError) as error:
        check_publishable(document(*blocks))
    assert (error.value.status_code, error.value.code) == (422, "invalid_form")
    return error.value


def broken_sources() -> dict:
    """Blocks above and below the block whose condition asks for option o1."""
    source_id = str(uuid.uuid4())
    choice = question("single_choice", labels=LABELS, id=source_id)
    other_option = question("single_choice", id=source_id, options=[{"id": "o2", "label": "No"}])
    return {
        "removed": ([question()], []),
        "moved below": ([], [choice]),
        "changed to text": ([question("short_text", id=source_id)], []),
        "changed to a number": ([question("number", id=source_id)], []),
        "changed to a date": ([question("date", id=source_id)], []),
        "changed to a rating": ([question("rating", id=source_id)], []),
        "lost the option": ([other_option], []),
    }, {"question_id": source_id, "any_of": ["o1"]}


BROKEN, BROKEN_CONDITION = broken_sources()


@pytest.mark.parametrize(("above", "below"), BROKEN.values(), ids=BROKEN)
def test_broken_conditions_cannot_be_published(above, below):
    why = question(show_if=BROKEN_CONDITION)
    error = publish_error(*above, why, *below)
    assert error.errors == {id_of(why): BROKEN_QUESTION_CONDITION}

    for block in (
        {"type": "paragraph", "attrs": {"show_if": BROKEN_CONDITION}},
        {"type": "heading", "attrs": {"level": 1, "show_if": BROKEN_CONDITION}},
        {"type": "image", "attrs": {"image_id": "x", "alt": "", "show_if": BROKEN_CONDITION}},
    ):
        error = publish_error(*above, block, *below, question())
        assert (error.message, error.errors) == (BROKEN_OTHER_CONDITION, {})


def test_a_question_cannot_depend_on_itself():
    why = question("rating")
    why["attrs"]["show_if"] = after(why, "1")
    assert publish_error(why).errors == {id_of(why): BROKEN_QUESTION_CONDITION}


@pytest.mark.parametrize(
    ("kind", "good", "bad"),
    [("rating", ["1", "5"], ["0", "6", "01", "1.0"]), ("scale", ["0", "10"], ["11", "-1", ""])],
)
def test_steps_that_a_condition_can_ask_for(kind, good, bad):
    source = question(kind)
    for value in good:
        # One value that still exists is enough.
        check_publishable(document(source, question(show_if=after(source, value, "gone"))))
    assert publish_error(source, question(show_if=after(source, *bad))).errors


def test_texts_and_questions_are_reported_together():
    text = {"type": "paragraph", "attrs": {"show_if": BROKEN_CONDITION}}
    untitled = question(title="", show_if=BROKEN_CONDITION)
    why = question(show_if=BROKEN_CONDITION)
    error = publish_error(text, untitled, why)
    assert error.message == BROKEN_OTHER_CONDITION
    assert error.errors == {
        id_of(untitled): "Please add a title to this question.",
        id_of(why): BROKEN_QUESTION_CONDITION,
    }


def test_working_conditions_on_texts_and_pictures():
    source = question("rating")
    condition = after(source, "5")
    check_publishable(
        document(
            source,
            {"type": "paragraph", "attrs": {"show_if": condition}},
            {"type": "image", "attrs": {"image_id": "x", "alt": "", "show_if": condition}},
        )
    )


# Through the API


def test_drafts_keep_broken_conditions_but_do_not_publish(form):
    why = question(show_if=BROKEN_CONDITION)
    form.save(why)
    data = {"revision": form.revision}
    response = form.client.send("POST", f"/forms/{form.id}/publish", data)
    assert response.status_code == 422
    assert response.json()["errors"] == {id_of(why): BROKEN_QUESTION_CONDITION}


@pytest.fixture
def survey(form):
    """Two people answered a form whose second question is hidden for one of them."""
    liked = question("single_choice", "Did you like it?", LABELS)
    why = question("long_text", "Why not?", show_if=after(liked, "o2"))
    version_id = form.publish(liked, why)
    form.why = id_of(why)
    assert form.submit(version_id, {id_of(liked): "o2"}).status_code == 422
    for answers in (
        {id_of(liked): "o2", id_of(why): "Too short"},
        {id_of(liked): "o1", id_of(why): "Typed before changing the first answer"},
    ):
        assert form.submit(version_id, answers).status_code == 201
    return form


def test_a_submission_leaves_out_hidden_answers(survey):
    stored = Submission.objects.order_by("submitted_at").values_list("answers", flat=True)
    assert [survey.why in answers for answers in stored] == [True, False]
    [newest, oldest] = survey.responses()["items"]
    assert survey.why not in newest["answers"]
    assert oldest["answers"][survey.why] == "Too short"


def test_summary_and_csv_with_hidden_questions(survey):
    summary = survey.summary()
    assert summary["total"] == 2
    assert [item["answered"] for item in summary["questions"]] == [2, 1]
    assert summary["questions"][1]["answers"] == ["Too short"]

    response = survey.client.send("GET", f"/forms/{survey.id}/responses.csv")
    content = b"".join(response.streaming_content).decode("utf-8-sig")
    rows = list(csv.reader(io.StringIO(content)))
    assert [row[1:] for row in rows] == [
        ["Did you like it?", "Why not?"],
        ["Yes", ""],
        ["No", "Too short"],
    ]


def test_each_version_keeps_its_own_conditions(form):
    source = question("rating")
    old = form.publish(source, question(id=str(uuid.UUID(int=1)), show_if=after(source, "1")))
    new = form.publish(source, question(id=str(uuid.UUID(int=1))))
    assert form.submit(old, {id_of(source): 5}).status_code == 201
    assert form.submit(new, {id_of(source): 5}).status_code == 422
