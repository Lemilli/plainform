import csv
import io
import uuid

from forms.models import Form, Submission
from tests.conftest import question


def ids(*blocks):
    return [block["attrs"]["id"] for block in blocks]


def read_csv(form):
    path = f"/forms/{form.id}/responses.csv"
    response = form.client.send("GET", path, headers={"Accept": "text/csv"})
    assert response.status_code == 200
    content = b"".join(response.streaming_content).decode("utf-8-sig")
    return response, list(csv.reader(io.StringIO(content)))


def test_no_responses(form):
    empty = {"columns": [], "items": [], "total": 0, "page": 1, "page_size": 50}
    assert form.responses() == empty


def test_columns_and_labels_across_versions(form):
    name = question(title="Name", required=False)
    color = question("single_choice", "Color", ["Red", "Green"], required=False)
    extras = question("checkboxes", "Extras", ["Tea", "Cake"], required=False)
    name_id, color_id, extras_id = ids(name, color, extras)
    old = form.publish(name, color, extras)
    form.submit(old, {name_id: "Ana", color_id: "o1", extras_id: ["o1", "o2"]})

    renamed = question("single_choice", "Colour", ["Crimson"], id=color_id, required=False)
    age = question("number", "Age", required=False)
    new = form.publish(age, renamed)
    form.submit(new, {age["attrs"]["id"]: 40, color_id: "o1"})

    body = form.responses()
    assert body["columns"] == [
        {"question_id": age["attrs"]["id"], "title": "Age", "kind": "number", "removed": False},
        {"question_id": color_id, "title": "Colour", "kind": "single_choice", "removed": False},
        {"question_id": name_id, "title": "Name", "kind": "short_text", "removed": True},
        {"question_id": extras_id, "title": "Extras", "kind": "checkboxes", "removed": True},
    ]
    assert body["total"] == 2
    assert [item["answers"] for item in body["items"]] == [
        {age["attrs"]["id"]: 40, color_id: "Crimson"},
        {name_id: "Ana", color_id: "Red", extras_id: ["Tea", "Cake"]},
    ]

    _, rows = read_csv(form)
    assert rows[0] == ["Submitted at (UTC)", "Age", "Colour", "Name", "Extras"]
    assert [row[1:] for row in rows[1:]] == [
        ["40", "Crimson", "", ""],
        ["", "Red", "Ana", "Tea, Cake"],
    ]


def test_new_question_types_in_the_table_and_the_csv(form):
    size = question("dropdown", "Size", ["Small", "Large"])
    rating, scale = question("rating", "Rating"), question("scale", "Scale")
    size_id, rating_id, scale_id = ids(size, rating, scale)
    version_id = form.publish(size, rating, scale)
    form.submit(version_id, {size_id: "o2", rating_id: 4.0, scale_id: 0})

    [item] = form.responses()["items"]
    assert item["answers"] == {size_id: "Large", rating_id: 4, scale_id: 0}
    _, rows = read_csv(form)
    assert rows[1][1:] == ["Large", "4", "0"]


def add_submissions(form, count):
    saved = Form.objects.get(id=form.id)
    Submission.objects.bulk_create(
        Submission(form=saved, version=saved.current_version, token=uuid.uuid4(), answers={})
        for _ in range(count)
    )


def test_pages(form):
    form.publish(question(required=False))
    add_submissions(form, 60)
    first, second = form.responses(1), form.responses(2)
    assert (first["total"], first["page_size"]) == (60, 50)
    assert (len(first["items"]), len(second["items"]), second["page"]) == (50, 10, 2)
    items = first["items"] + second["items"]
    assert len({item["id"] for item in items}) == 60
    times = [item["submitted_at"] for item in items]
    assert times == sorted(times, reverse=True)
    assert form.responses(99)["page"] == 2
    assert form.responses("x")["page"] == 1
    assert form.responses("9" * 40)["page"] == 2

    _, rows = read_csv(form)
    assert len(rows) == 61


def test_page_does_not_query_per_response(form, django_assert_num_queries):
    form.publish(question(required=False))
    add_submissions(form, 20)
    with django_assert_num_queries(6):  # session, user, form, versions, count, page
        form.responses()


def test_delete_response(form):
    version_id = form.publish(question(required=False))
    form.submit(version_id, {})
    path = f"/forms/{form.id}/responses/{form.responses()['items'][0]['id']}"
    assert form.client.send("DELETE", path).status_code == 204
    assert form.client.send("DELETE", path).status_code == 404
    assert form.responses()["total"] == 0


def test_csv_escapes_formulas_but_not_numbers(form):
    texts = ["=1+1", "+1", "-1", "@sum", "a=b", 'say "hi", ok\nbye']
    note = question("long_text", "=Note", required=False)
    amount = question("number", "Amount", required=False)
    choice = question("checkboxes", "Choice", ["=A", "B"], required=False)
    note_id, amount_id, choice_id = ids(note, amount, choice)
    version_id = form.publish(note, amount, choice)
    for text in reversed(texts):
        form.submit(version_id, {note_id: text, amount_id: -5.5, choice_id: ["o1", "o2"]})

    _, rows = read_csv(form)
    assert rows[0][1:] == ["'=Note", "Amount", "Choice"]
    assert [row[1] for row in rows[1:]] == ["'=1+1", "'+1", "'-1", "'@sum", *texts[4:]]
    assert {(row[2], row[3]) for row in rows[1:]} == {("-5.5", "'=A, B")}


def test_csv_file_name(form):
    form.publish(question(), title='Café "Ü"\n/ 陶芸')
    response, _ = read_csv(form)
    assert response["Content-Type"] == "text/csv; charset=utf-8"
    assert response["Content-Disposition"] == (
        "attachment; filename*=utf-8''Caf%C3%A9%20%C3%9C%20%E9%99%B6%E8%8A%B8.csv"
    )

    form.save(question(), title="")
    response, _ = read_csv(form)
    assert response["Content-Disposition"] == 'attachment; filename="Untitled.csv"'
