import pytest

from forms.answers import check_answers
from forms.documents import list_questions
from tests.conftest import document, question


def check(kind, value, **attrs):
    labels = ["Red", "Green"] if kind in ("single_choice", "checkboxes", "dropdown") else ()
    block = question(kind, labels=labels, **attrs)
    question_id = block["attrs"]["id"]
    answers, errors = check_answers(list_questions(document(block)), {question_id: value})
    return answers.get(question_id), errors.get(question_id)


@pytest.mark.parametrize(
    ("kind", "value", "stored"),
    [
        ("short_text", "  Ana ", "Ana"),
        ("short_text", "a" * 500, "a" * 500),
        ("long_text", "Line one\nLine two", "Line one\nLine two"),
        ("long_text", "a" * 5000, "a" * 5000),
        ("email", " ana@example.com ", "ana@example.com"),
        ("number", 0, 0),
        ("number", -2.5, -2.5),
        ("date", "2028-02-29", "2028-02-29"),
        ("single_choice", "o2", "o2"),
        ("checkboxes", ["o2", "o1"], ["o1", "o2"]),
        ("dropdown", "o2", "o2"),
        ("rating", 1, 1),
        ("rating", 5, 5),
        ("scale", 0, 0),
        ("scale", 10, 10),
    ],
)
def test_valid_answers(kind, value, stored):
    assert check(kind, value) == (stored, None)


@pytest.mark.parametrize(
    ("kind", "value", "message"),
    [
        ("short_text", "a" * 501, "Please use 500 characters or fewer."),
        ("short_text", 5, "Please enter text."),
        ("long_text", "a" * 5001, "Please use 5,000 characters or fewer."),
        ("email", "ana@", "Please enter a valid email."),
        ("email", 5, "Please enter a valid email."),
        ("email", "a@" + "b" * 260 + ".com", "Please enter a valid email."),
        ("number", "5", "Please enter a valid number."),
        ("number", True, "Please enter a valid number."),
        ("number", False, "Please enter a valid number."),
        ("number", float("nan"), "Please enter a valid number."),
        ("number", float("inf"), "Please enter a valid number."),
        ("number", 10**400, "Please enter a valid number."),
        ("date", "2027-02-29", "Please enter a valid date."),
        ("date", "20270201", "Please enter a valid date."),
        ("date", "2027-W05-1", "Please enter a valid date."),
        ("date", "2027-2-1", "Please enter a valid date."),
        ("date", "2027-02-01T10:00", "Please enter a valid date."),
        ("date", 20270201, "Please enter a valid date."),
        ("single_choice", "o3", "Please select an option from the list."),
        ("single_choice", ["o1"], "Please select an option from the list."),
        ("checkboxes", "o1", "Please select options from the list."),
        ("checkboxes", ["o1", "o3"], "Please select options from the list."),
        ("checkboxes", [["o1"]], "Please select options from the list."),
        ("checkboxes", ["o1", "o1"], "Please select each option only once."),
        ("dropdown", "o3", "Please select an option from the list."),
        ("dropdown", ["o1"], "Please select an option from the list."),
    ],
)
def test_invalid_answers(kind, value, message):
    assert check(kind, value) == (None, message)
    assert check(kind, value, required=False) == (None, message)


@pytest.mark.parametrize(
    ("kind", "message"),
    [
        ("short_text", "Please answer this question."),
        ("long_text", "Please answer this question."),
        ("email", "Please enter your email."),
        ("number", "Please enter a number."),
        ("date", "Please enter a date."),
        ("single_choice", "Please select an option."),
        ("checkboxes", "Please select at least one option."),
        ("dropdown", "Please select an option."),
        ("rating", "Please choose a rating."),
        ("scale", "Please choose a number from 0 to 10."),
    ],
)
@pytest.mark.parametrize("empty", [None, "", "  \n ", []])
def test_empty_answers(kind, message, empty):
    assert check(kind, empty) == (None, message)
    assert check(kind, empty, required=False) == (None, None)


@pytest.mark.parametrize(
    ("kind", "message", "outside"),
    [
        ("rating", "Please choose a rating.", [0, 6]),
        ("scale", "Please choose a number from 0 to 10.", [-1, 11]),
    ],
)
def test_steps_must_be_whole_numbers_in_range(kind, message, outside):
    wrong = [3.5, True, False, "3", [3], {"value": 3}, float("nan"), float("inf"), 10**400]
    for value in outside + wrong:
        assert check(kind, value) == (None, message), value
        assert check(kind, value, required=False) == (None, message), value


@pytest.mark.parametrize("kind", ["rating", "scale"])
def test_a_whole_float_is_stored_as_an_integer(kind):
    stored, error = check(kind, 3.0)
    assert (stored, type(stored), error) == (3, int, None)


def test_answers_to_unknown_questions_are_ignored():
    assert check_answers([], {"nothing": "here"}) == ({}, {})
