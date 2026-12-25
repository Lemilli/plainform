import uuid

import pytest

from config.errors import ApiError
from forms.design import DESIGN_CHOICES, clean_design, default_design
from forms.models import Form
from tests.conftest import DEFAULT_DESIGN, NIGHT_DESIGN, question


def detail(form) -> dict:
    return form.client.send("GET", f"/forms/{form.id}").json()


def test_every_choice_is_valid():
    assert clean_design(default_design()) == DEFAULT_DESIGN
    for name, choices in DESIGN_CHOICES.items():
        for choice in choices:
            design = {**DEFAULT_DESIGN, name: choice}
            assert clean_design(design) == design


def test_pictures_are_optional():
    pictures = {"cover": str(uuid.uuid4()), "logo": str(uuid.uuid4())}
    for name, image_id in pictures.items():
        design = {**DEFAULT_DESIGN, name: image_id}
        assert clean_design(design) == design
    assert clean_design({**DEFAULT_DESIGN, **pictures}) == {**DEFAULT_DESIGN, **pictures}


def test_unset_pictures_are_left_out(form):
    """Otherwise a form published earlier would suddenly report unpublished changes."""
    name = question()
    form.publish(name)
    unset = {**DEFAULT_DESIGN, "cover": None, "logo": None}
    assert form.save(name, design=unset)["has_unpublished_changes"] is False
    assert detail(form)["design"] == DEFAULT_DESIGN
    cover = {**DEFAULT_DESIGN, "cover": str(uuid.uuid4())}
    assert form.save(name, design=cover)["has_unpublished_changes"] is True
    form.publish(name, design=cover)
    assert form.public()["design"] == cover


INVALID_DESIGNS = [
    None,
    "green",
    [],
    {},
    {"accent": "green"},
    {**DEFAULT_DESIGN, "colour": "red"},
    {name: value for name, value in DEFAULT_DESIGN.items() if name != "layout"},
    {**DEFAULT_DESIGN, "accent": "#ff0000"},
    {**DEFAULT_DESIGN, "accent": "Green"},
    {**DEFAULT_DESIGN, "accent": "white"},  # a background, not an accent
    {**DEFAULT_DESIGN, "background": None},
    {**DEFAULT_DESIGN, "font": ["plain"]},
    {**DEFAULT_DESIGN, "layout": {}},
    {**DEFAULT_DESIGN, "layout": True},
    {**DEFAULT_DESIGN, "cover": ""},
    {**DEFAULT_DESIGN, "cover": "https://example.com/cover.png"},
    {**DEFAULT_DESIGN, "logo": 5},
    {**DEFAULT_DESIGN, "logo": ["x"]},
    {"cover": None, "logo": None},
]


@pytest.mark.parametrize("bad", INVALID_DESIGNS)
def test_invalid_designs(bad):
    with pytest.raises(ApiError) as error:
        clean_design(bad)
    assert (error.value.status_code, error.value.code) == (422, "invalid_design")


def test_an_invalid_design_saves_nothing(form):
    data = {"revision": 1, "title": "New", "design": {"accent": "green"}}
    response = form.client.send("PATCH", f"/forms/{form.id}", data)
    assert (response.status_code, response.json()["code"]) == (422, "invalid_design")
    body = detail(form)
    assert (body["title"], body["design"], body["revision"]) == ("", DEFAULT_DESIGN, 1)


def test_save_only_the_design(form):
    name = question()
    form.save(name)
    data = {"revision": 2, "design": NIGHT_DESIGN}
    first = form.client.send("PATCH", f"/forms/{form.id}", data)
    assert (first.status_code, first.json()["revision"]) == (200, 3)
    body = detail(form)
    assert (body["title"], body["design"]) == ("Feedback", NIGHT_DESIGN)
    assert body["draft_doc"]["content"] == [name]

    # The same save again, because the first reply was lost.
    again = form.client.send("PATCH", f"/forms/{form.id}", data)
    assert (again.status_code, again.json()) == (200, first.json())
    data["design"] = DEFAULT_DESIGN
    response = form.client.send("PATCH", f"/forms/{form.id}", data)
    assert response.json()["code"] == "stale_revision"


def test_the_design_is_an_unpublished_change(form):
    name = question()
    form.publish(name)
    assert form.save(name, design=NIGHT_DESIGN)["has_unpublished_changes"] is True
    assert detail(form)["has_unpublished_changes"] is True
    assert form.save(name, design=DEFAULT_DESIGN)["has_unpublished_changes"] is False


def test_each_version_keeps_its_design(form):
    name = question()
    form.publish(name)
    form.save(name, design=NIGHT_DESIGN)
    assert form.public()["design"] == DEFAULT_DESIGN

    form.publish(name)
    assert form.public()["design"] == NIGHT_DESIGN
    form.save(name, design=DEFAULT_DESIGN)
    form.set_open(False)
    assert form.public()["design"] == NIGHT_DESIGN
    versions = Form.objects.get(id=form.id).versions.order_by("number")
    assert list(versions.values_list("design", flat=True)) == [DEFAULT_DESIGN, NIGHT_DESIGN]
