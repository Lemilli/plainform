"""Decides whether a question is shown. The browser follows the same rules."""


def is_shown(condition: dict | None, answers: dict) -> bool:
    """`answers` holds the valid answers to the shown questions further up, by question id.

    Hidden and unanswered questions have no entry there, which hides everything that depends
    on them.
    """
    if condition is None:
        return True
    given = _as_values(answers.get(condition["question_id"]))
    return any(value in condition["any_of"] for value in given)


def _as_values(answer) -> list[str]:
    """Option ids stay as they are, ratings and scales become text: 0 is "0"."""
    if answer is None:
        return []
    return answer if isinstance(answer, list) else [str(answer)]
