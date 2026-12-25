import pytest

from tests.conftest import question


def answer(form, version_id, *all_answers):
    """Each answer set is a dict keyed by question block id. The last one is the newest."""
    for answers in all_answers:
        response = form.submit(version_id, answers)
        assert response.status_code == 201, response.content


def id_of(block) -> str:
    return block["attrs"]["id"]


def optional(kind, title="Question", labels=(), **attrs) -> dict:
    return question(kind, title, labels, required=False, **attrs)


def only(form) -> dict:
    """The summary of a form with a single question, without the parts that every type has."""
    [item] = form.summary()["questions"]
    return {key: item[key] for key in item if key not in ("question_id", "title", "removed")}


def options(*pairs) -> list[dict]:
    return [{"label": label, "count": count} for label, count in pairs]


def step_counts(first, *counts) -> list[dict]:
    return [{"value": value, "count": count} for value, count in enumerate(counts, start=first)]


def test_never_published(form):
    assert form.summary() == {"total": 0, "questions": []}


def test_no_responses(form):
    blocks = [
        optional("single_choice", "Color", ["Red", "Green"]),
        optional("rating", "Rating"),
        optional("scale", "Scale"),
        optional("number", "Age"),
        optional("short_text", "Name"),
    ]
    form.publish(*blocks)
    rest = [
        {"type": "choices", "options": options(("Red", 0), ("Green", 0))},
        {"type": "steps", "average": None, "counts": step_counts(1, *[0] * 5)},
        {"type": "steps", "average": None, "counts": step_counts(0, *[0] * 11)},
        {"type": "number", "average": None, "min": None, "max": None},
        {"type": "recent", "answers": []},
    ]
    assert form.summary() == {
        "total": 0,
        "questions": [
            {
                "question_id": id_of(block),
                "title": block["content"][0]["text"],
                "kind": block["attrs"]["kind"],
                "removed": False,
                "answered": 0,
                **expected,
            }
            for block, expected in zip(blocks, rest, strict=True)
        ],
    }


@pytest.mark.parametrize("kind", ["single_choice", "dropdown"])
def test_one_choice(form, kind):
    color = optional(kind, labels=["Red", "Green", "Blue"])
    picks = [{id_of(color): "o2"}, {id_of(color): "o2"}, {id_of(color): "o1"}, {}]
    answer(form, form.publish(color), *picks)
    assert form.summary()["total"] == 4
    assert only(form) == {
        "kind": kind,
        "type": "choices",
        "answered": 3,
        "options": options(("Red", 1), ("Green", 2), ("Blue", 0)),
    }


def test_checkboxes_count_people_and_picks(form):
    extras = optional("checkboxes", labels=["Tea", "Cake", "Jam"])
    picks = [{id_of(extras): ["o1", "o2"]}, {id_of(extras): ["o2"]}, {id_of(extras): []}]
    answer(form, form.publish(extras), *picks)
    result = only(form)
    assert result["answered"] == 2
    assert result["options"] == options(("Tea", 1), ("Cake", 2), ("Jam", 0))


def test_steps(form):
    rating, scale = optional("rating"), optional("scale")
    rows = [{id_of(rating): 5, id_of(scale): 0}, {id_of(rating): 4, id_of(scale): 10}]
    answer(form, form.publish(rating, scale), *rows, {id_of(rating): 4})
    first, second = form.summary()["questions"]
    assert (first["answered"], first["average"]) == (3, pytest.approx(13 / 3))
    assert first["counts"] == step_counts(1, 0, 0, 0, 2, 1)
    assert (second["answered"], second["average"]) == (2, 5)
    assert second["counts"] == step_counts(0, 1, *[0] * 9, 1)


def test_numbers(form):
    age = optional("number")
    answer(form, form.publish(age), *({id_of(age): value} for value in (-2.5, 0, 10)))
    assert only(form) == {
        "kind": "number", "type": "number", "answered": 3, "average": 2.5, "min": -2.5, "max": 10
    }  # fmt: skip


def test_the_largest_numbers_do_not_overflow(form):
    age = optional("number")
    huge = [{id_of(age): 1.7e308}] * 3 + [{id_of(age): 1.5}]
    answer(form, form.publish(age), *huge)
    result = only(form)
    assert result["average"] == pytest.approx(1.275e308)
    assert (result["min"], float(result["max"])) == (1.5, 1.7e308)


def test_the_five_newest_texts(form):
    name = optional("short_text")
    answer(form, form.publish(name), *({id_of(name): f"Person {n}"} for n in range(7)), {})
    result = only(form)
    assert result["answered"] == 7
    assert result["answers"] == [f"Person {n}" for n in (6, 5, 4, 3, 2)]


def test_removed_questions_come_last(form):
    name, age = optional("short_text", "Name"), optional("number", "Age")
    answer(form, form.publish(name, age), {id_of(name): "Ana", id_of(age): 30})
    answer(form, form.publish(age), {id_of(age): 50})

    summary = form.summary()
    assert summary["total"] == 2
    seen = [(item["title"], item["removed"], item["answered"]) for item in summary["questions"]]
    assert seen == [("Age", False, 2), ("Name", True, 1)]
    assert summary["questions"][0]["average"] == 40
    assert summary["questions"][1]["answers"] == ["Ana"]
    columns = form.responses()["columns"]
    assert [item["question_id"] for item in summary["questions"]] == [
        column["question_id"] for column in columns
    ]


def test_renamed_and_removed_options(form):
    color = optional("single_choice", "Color", ["Red", "Green", "Blue"])
    color_id = id_of(color)
    answer(form, form.publish(color), {color_id: "o1"}, {color_id: "o2"}, {color_id: "o2"})

    changed = optional("single_choice", "Colour", ["Crimson"], id=color_id)
    changed["attrs"]["options"].append({"id": "new", "label": "Pink"})
    answer(form, form.publish(changed), {color_id: "o1"})

    [item] = form.summary()["questions"]
    assert (item["title"], item["answered"]) == ("Colour", 4)
    # Green was removed but chosen, Blue was removed and never chosen.
    assert item["options"] == options(("Crimson", 2), ("Pink", 0), ("Green", 2))


def test_a_removed_question_keeps_its_last_labels(form):
    color = optional("dropdown", "Color", ["Red"])
    answer(form, form.publish(color), {id_of(color): "o1"})
    form.publish(optional("dropdown", "Color", ["Crimson"], id=id_of(color)))
    form.publish(optional("short_text"))
    removed = form.summary()["questions"][1]
    assert (removed["removed"], removed["options"]) == (True, options(("Crimson", 1)))


def test_only_answers_that_fit_the_new_kind_are_counted(form):
    text = optional("short_text")
    answer(form, form.publish(text), {id_of(text): "5"})
    number = optional("number", id=id_of(text))
    answer(form, form.publish(number), {id_of(text): 100})
    rating = optional("rating", id=id_of(text))
    answer(form, form.publish(rating), {id_of(text): 4})

    assert form.summary()["total"] == 3
    result = only(form)
    assert (result["kind"], result["answered"], result["average"]) == ("rating", 1, 4)


def test_choices_stay_when_the_kind_of_choice_changes(form):
    extras = optional("checkboxes", labels=["Tea", "Cake"])
    answer(form, form.publish(extras), {id_of(extras): ["o1", "o2"]})
    one = optional("dropdown", labels=["Tea", "Cake"], id=id_of(extras))
    answer(form, form.publish(one), {id_of(extras): "o1"})
    result = only(form)
    assert (result["kind"], result["answered"]) == ("dropdown", 2)
    assert result["options"] == options(("Tea", 2), ("Cake", 1))


def test_a_scale_that_became_a_rating(form):
    scale = optional("scale")
    answer(form, form.publish(scale), *({id_of(scale): value} for value in (0, 4, 9)))
    rating = optional("rating", id=id_of(scale))
    answer(form, form.publish(rating), {id_of(scale): 5})
    result = only(form)
    # 4 of 10 is not 4 of 5, so only the rating counts.
    assert (result["kind"], result["answered"], result["average"]) == ("rating", 1, 5)


def test_queries_do_not_grow_with_responses(form, django_assert_num_queries):
    name = optional("short_text")
    answer(form, form.publish(name), *({id_of(name): "x"} for _ in range(8)))
    form.publish(name)
    with django_assert_num_queries(5):  # session, user, form, versions, answers
        form.client.send("GET", f"/forms/{form.id}/summary")
