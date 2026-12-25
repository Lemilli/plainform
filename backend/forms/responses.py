"""Turns stored answers into a table, for the responses page and the CSV file."""

import csv
import re

from forms.documents import CHOICE_KINDS
from forms.models import Form

FORMULA_STARTS = ("=", "+", "-", "@", "\t", "\r")


class ResponseTable:
    def __init__(self, form: Form):
        versions = list(form.versions.order_by("-number").only("id", "questions"))
        self.columns = _columns(versions)
        self.questions = {
            version.id: {question["id"]: question for question in version.questions}
            for version in versions
        }

    def answers(self, submission) -> dict:
        questions = self.questions[submission.version_id]
        return {
            question_id: _readable(questions[question_id], value)
            for question_id, value in submission.answers.items()
        }


def _columns(versions) -> list[dict]:
    """The newest version's questions in order, then removed ones as last published."""
    columns = {}
    for index, version in enumerate(versions):
        for question in version.questions:
            columns.setdefault(
                question["id"],
                {
                    "question_id": question["id"],
                    "title": question["title"],
                    "kind": question["kind"],
                    "removed": index > 0,
                },
            )
    return list(columns.values())


def _readable(question: dict, value):
    if question["kind"] not in CHOICE_KINDS:
        return value
    labels = {option["id"]: option["label"] for option in question["options"]}
    return [labels[item] for item in value] if isinstance(value, list) else labels[value]


class _Echo:
    """A file for csv.writer that hands each line back instead of storing it."""

    def write(self, line: str) -> str:
        return line


def csv_lines(table: ResponseTable, submissions):
    writer = csv.writer(_Echo())
    yield "\ufeff"  # makes Excel read the file as UTF-8
    titles = [_csv_cell(column["title"]) for column in table.columns]
    yield writer.writerow(["Submitted at (UTC)", *titles])
    for submission in submissions:
        answers = table.answers(submission)
        cells = [_csv_cell(answers.get(column["question_id"], "")) for column in table.columns]
        yield writer.writerow([f"{submission.submitted_at:%Y-%m-%d %H:%M:%S}", *cells])


def _csv_cell(value):
    if isinstance(value, list):
        value = ", ".join(value)
    if isinstance(value, str) and value.startswith(FORMULA_STARTS):
        return "'" + value
    return value


def csv_filename(title: str) -> str:
    words = re.sub(r'[\x00-\x1f\x7f\\/:*?"<>|]', " ", title).split()
    return f"{' '.join(words) or 'Untitled'}.csv"
