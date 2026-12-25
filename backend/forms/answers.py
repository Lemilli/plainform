"""Checks a respondent's answers against the questions of the version they opened."""

import math
import re
from datetime import date

from django.core.exceptions import ValidationError
from django.core.validators import validate_email

from forms.conditions import is_shown

MAX_LENGTHS = {"short_text": 500, "long_text": 5000, "email": 254}
# The whole numbers a respondent can choose from.
STEPS = {"rating": range(1, 6), "scale": range(0, 11)}
DATE_PATTERN = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")

REQUIRED_MESSAGES = {
    "short_text": "Please answer this question.",
    "long_text": "Please answer this question.",
    "single_choice": "Please select an option.",
    "checkboxes": "Please select at least one option.",
    "dropdown": "Please select an option.",
    "number": "Please enter a number.",
    "email": "Please enter your email.",
    "date": "Please enter a date.",
    "rating": "Please choose a rating.",
    "scale": "Please choose a number from 0 to 10.",
}


class InvalidAnswer(Exception):
    pass


def check_answers(questions: list[dict], raw: dict) -> tuple[dict, dict[str, str]]:
    """Returns the cleaned answers and the errors, both keyed by question id.

    Hidden questions are skipped. An invalid answer only gets its own error: the questions that
    depend on it stay hidden until it is corrected.
    """
    answers, errors = {}, {}
    for question in questions:
        if not is_shown(question.get("show_if"), answers):
            continue
        question_id, kind = question["id"], question["kind"]
        value = raw.get(question_id)
        if isinstance(value, str):
            value = value.strip()
        if value is None or value == "" or value == []:
            if question["required"]:
                errors[question_id] = REQUIRED_MESSAGES[kind]
            continue
        try:
            answers[question_id] = CHECKS[kind](question, value)
        except InvalidAnswer as error:
            errors[question_id] = str(error)
    return answers, errors


def _check_text(question: dict, value) -> str:
    if not isinstance(value, str):
        raise InvalidAnswer("Please enter text.")
    limit = MAX_LENGTHS[question["kind"]]
    if len(value) > limit:
        raise InvalidAnswer(f"Please use {limit:,} characters or fewer.")
    return value


def _check_email(question: dict, value) -> str:
    try:
        value = _check_text(question, value)
        validate_email(value)
    except (InvalidAnswer, ValidationError) as error:
        raise InvalidAnswer("Please enter a valid email.") from error
    return value


def _check_number(question: dict, value) -> int | float:
    try:
        if type(value) in (int, float) and math.isfinite(value):
            return value
    except OverflowError:  # an integer too large for a float
        pass
    raise InvalidAnswer("Please enter a valid number.")


def _check_date(question: dict, value) -> str:
    try:
        if isinstance(value, str) and DATE_PATTERN.fullmatch(value):
            date.fromisoformat(value)
            return value
    except ValueError:  # the right shape, but not a real day
        pass
    raise InvalidAnswer("Please enter a valid date.")


def _check_step(question: dict, value) -> int:
    kind = question["kind"]
    if type(value) not in (int, float) or value not in STEPS[kind]:
        raise InvalidAnswer(REQUIRED_MESSAGES[kind])
    return int(value)  # 3.0 is stored as 3


def _check_one_option(question: dict, value) -> str:
    if not any(option["id"] == value for option in question["options"]):
        raise InvalidAnswer("Please select an option from the list.")
    return value


def _check_checkboxes(question: dict, value) -> list[str]:
    option_ids = [option["id"] for option in question["options"]]
    if not isinstance(value, list) or not all(item in option_ids for item in value):
        raise InvalidAnswer("Please select options from the list.")
    if any(value.count(item) > 1 for item in value):
        raise InvalidAnswer("Please select each option only once.")
    return [option_id for option_id in option_ids if option_id in value]


CHECKS = {
    "short_text": _check_text,
    "long_text": _check_text,
    "single_choice": _check_one_option,
    "checkboxes": _check_checkboxes,
    "dropdown": _check_one_option,
    "number": _check_number,
    "email": _check_email,
    "date": _check_date,
    "rating": _check_step,
    "scale": _check_step,
}
