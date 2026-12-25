"""Adds up the answers to each question, for the summary on the responses page."""

from collections import Counter, defaultdict
from statistics import mean

from forms.answers import STEPS
from forms.responses import ResponseTable

RECENT_ANSWERS = 5

SUMMARY_TYPES = {
    "single_choice": "choices",
    "checkboxes": "choices",
    "dropdown": "choices",
    "rating": "steps",
    "scale": "steps",
    "number": "number",
    "short_text": "recent",
    "long_text": "recent",
    "email": "recent",
    "date": "recent",
}


def summarise(table: ResponseTable, submissions) -> dict:
    """`submissions` are pairs of version id and stored answers, newest first."""
    types = {column["question_id"]: SUMMARY_TYPES[column["kind"]] for column in table.columns}
    values = defaultdict(list)
    total = 0
    for version_id, answers in submissions:
        total += 1
        for question_id, value in answers.items():
            answered_kind = table.questions[version_id][question_id]["kind"]
            if SUMMARY_TYPES[answered_kind] == types[question_id]:
                values[question_id].append(value)

    questions = []
    for column in table.columns:
        question_id = column["question_id"]
        history = [
            version[question_id] for version in table.questions.values() if question_id in version
        ]
        summary_type = types[question_id]
        result = SUMMARIES[summary_type](history, values[question_id])
        questions.append({**column, "type": summary_type, **result})
    return {"total": total, "questions": questions}


# Each of these gets the question as it was in every version, newest first, and its answers.


def _choices(history: list[dict], values: list) -> dict:
    counts = Counter()
    for value in values:
        counts.update(value if isinstance(value, list) else [value])
    labels = {}
    for question in history:
        for option in question["options"]:
            labels.setdefault(option["id"], option["label"])
    current = {option["id"] for option in history[0]["options"]}
    options = [
        {"label": label, "count": counts[option_id]}
        for option_id, label in labels.items()
        if option_id in current or counts[option_id]
    ]
    return {"answered": len(values), "options": options}


def _steps(history: list[dict], values: list) -> dict:
    steps = STEPS[history[0]["kind"]]
    # A scale that became a rating can have answers above 5.
    values = [value for value in values if value in steps]
    counts = Counter(values)
    return {
        "answered": len(values),
        "average": mean(values) if values else None,
        "counts": [{"value": step, "count": counts[step]} for step in steps],
    }


def _number(history: list[dict], values: list) -> dict:
    return {
        "answered": len(values),
        # `mean` is exact, so even the largest allowed numbers cannot overflow.
        "average": mean(values) if values else None,
        "min": min(values, default=None),
        "max": max(values, default=None),
    }


def _recent(history: list[dict], values: list) -> dict:
    return {"answered": len(values), "answers": values[:RECENT_ANSWERS]}


SUMMARIES = {"choices": _choices, "steps": _steps, "number": _number, "recent": _recent}
