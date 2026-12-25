import uuid
from datetime import timedelta

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from forms import images
from forms.models import Image
from tests.conftest import DEFAULT_DESIGN, ApiClient, FormHelper, question
from tests.pictures import JPEG, png

MAX_BYTES = 2 * 1024 * 1024


def upload(client, content=None, content_type="image/png", **extra):
    content = png() if content is None else content
    extra["CONTENT_TYPE"] = content_type  # the test client leaves it out for an empty body
    return client.generic("POST", "/api/images", content, content_type=content_type, **extra)


def uploaded(client, **kwargs) -> str:
    response = upload(client, **kwargs)
    assert response.status_code == 201, response.content
    return response.json()["id"]


def image_block(image_id, **attrs) -> dict:
    return {"type": "image", "attrs": {"image_id": image_id, "alt": "", **attrs}}


@pytest.mark.parametrize(
    ("content", "content_type"),
    [(png(), "image/png"), (JPEG, "image/jpeg"), (JPEG, "IMAGE/JPEG; charset=binary")],
)
def test_upload_and_fetch(owner, visitor, content, content_type):
    response = upload(owner, content, content_type)
    assert response.status_code == 201
    body = response.json()
    assert body == {"id": body["id"], "width": 16, "height": 9}
    image = Image.objects.get()
    assert (image.owner, image.size) == (owner.user, len(content))

    # A browser may ask for pictures only.
    response = visitor.get(f"/api/images/{body['id']}", headers={"Accept": "image/*"})
    assert (response.status_code, response.content) == (200, content)
    assert response["Content-Type"] == image.content_type in ("image/png", "image/jpeg")
    assert response["X-Content-Type-Options"] == "nosniff"
    assert response["Content-Security-Policy"] == "default-src 'none'; sandbox"
    assert response["Cache-Control"] == "public, max-age=31536000, immutable"
    assert "Cookie" not in response.get("Vary", "")


def test_unknown_picture(visitor):
    for image_id in (uuid.uuid4(), "x"):
        response = visitor.send("GET", f"/images/{image_id}")
        assert (response.status_code, response.json()["code"]) == (404, "not_found")
        assert "Cache-Control" not in response


@pytest.mark.parametrize(
    ("content", "content_type", "status", "code"),
    [
        (png(), "image/gif", 415, "unsupported_media_type"),
        (png(), "image/svg+xml", 415, "unsupported_media_type"),
        (png(), "application/json", 415, "unsupported_media_type"),
        (png(), "multipart/form-data; boundary=x", 415, "unsupported_media_type"),
        (png(), "", 415, "unsupported_media_type"),
        (b"", "text/plain", 415, "unsupported_media_type"),
        (png(size=MAX_BYTES + 1), "image/png", 413, "too_large"),
        (b"", "image/png", 422, "invalid_image"),
        (b"", "image/jpeg", 422, "invalid_image"),
        (b"{}", "image/png", 422, "invalid_image"),
        (JPEG, "image/png", 422, "invalid_image"),
        (png(), "image/jpeg", 422, "invalid_image"),
        (png()[:-5], "image/png", 422, "invalid_image"),
        (JPEG[:-5], "image/jpeg", 422, "invalid_image"),
        (png(4097, 1), "image/png", 422, "invalid_image"),
    ],
)
def test_refused_uploads(owner, content, content_type, status, code):
    response = upload(owner, content, content_type)
    assert (response.status_code, response.json()["code"]) == (status, code)
    assert response.json()["message"]
    assert not Image.objects.exists()


def test_the_largest_file(owner):
    image_id = uploaded(owner, content=png(size=MAX_BYTES))
    assert len(owner.get(f"/api/images/{image_id}").content) == MAX_BYTES


def test_uploading_needs_a_login_and_a_csrf_token(owner, visitor):
    response = upload(visitor)
    assert (response.status_code, response.json()["code"]) == (401, "not_authenticated")

    # The check itself reads the body, so it must know how to handle a picture.
    client = ApiClient(enforce_csrf_checks=True)
    client.force_login(owner.user)
    response = upload(client)
    assert (response.status_code, response.json()["code"]) == (403, "csrf_failed")
    client.send("GET", "/auth/me")
    token = client.cookies["csrftoken"].value
    assert upload(client, headers={"X-CSRFToken": token}).status_code == 201


def test_other_methods(owner):
    path = f"/images/{uploaded(owner)}"
    for method, target in (("GET", "/images"), ("DELETE", path), ("PUT", path)):
        assert owner.send(method, target).status_code == 405


def test_limit_of_files(owner, stranger, monkeypatch):
    monkeypatch.setattr(images, "MAX_IMAGES", 2)
    assert [upload(owner).status_code for _ in range(3)] == [201, 201, 409]
    assert upload(owner).json()["code"] == "image_limit"
    assert upload(stranger).status_code == 201


def test_limit_of_bytes(owner, monkeypatch):
    monkeypatch.setattr(images, "MAX_TOTAL_BYTES", 1000)
    assert upload(owner, png(size=600)).status_code == 201
    assert upload(owner, png(size=401)).status_code == 409
    assert upload(owner, png(size=400)).status_code == 201


def make_old(*image_ids, hours=25):
    created_at = timezone.now() - timedelta(hours=hours)
    Image.objects.filter(id__in=image_ids).update(created_at=created_at)


def kept(*image_ids) -> list[bool]:
    left = {str(image_id) for image_id in Image.objects.values_list("id", flat=True)}
    return [image_id in left for image_id in image_ids]


def test_unused_pictures_stay_while_there_is_room(owner):
    old = uploaded(owner)
    make_old(old)
    uploaded(owner)
    assert kept(old) == [True]  # "undo" may bring it back


def test_unused_pictures_make_room_after_an_hour(owner, stranger, monkeypatch):
    old, fresh, foreign = uploaded(owner), uploaded(owner), uploaded(stranger)
    make_old(old, foreign, hours=2)
    monkeypatch.setattr(images, "MAX_IMAGES", 2)
    new = uploaded(owner)
    assert kept(old, fresh, foreign, new) == [False, True, True, True]


def test_pictures_in_use_are_never_deleted(owner, monkeypatch):
    ids = [uploaded(owner) for _ in range(9)]
    unused, *used = ids
    block, asked, cover, logo, old_block, old_asked, old_cover, old_logo = used
    form = FormHelper(owner)
    form.publish(
        image_block(old_block),
        question(image_id=old_asked),
        design={**DEFAULT_DESIGN, "cover": old_cover, "logo": old_logo},
    )
    form.publish(question(), design=DEFAULT_DESIGN)
    form.save(
        image_block(block),
        question(image_id=asked),
        design={**DEFAULT_DESIGN, "cover": cover, "logo": logo},
    )
    make_old(*ids)
    monkeypatch.setattr(images, "MAX_IMAGES", len(ids))
    uploaded(owner)
    assert kept(unused, *used) == [False] + [True] * 8

    assert owner.send("DELETE", f"/forms/{form.id}").status_code == 204
    uploaded(owner)
    assert kept(*used) == [False] * 8


def test_someone_elses_form_does_not_keep_a_picture(owner, stranger, monkeypatch):
    image_id = uploaded(owner)
    FormHelper(stranger).save(image_block(image_id))
    make_old(image_id)
    monkeypatch.setattr(images, "MAX_IMAGES", 1)
    uploaded(owner)
    assert kept(image_id) == [False]


def test_the_clean_up_makes_room_and_survives_a_refused_upload(owner, monkeypatch):
    monkeypatch.setattr(images, "MAX_IMAGES", 2)
    first, second = uploaded(owner), uploaded(owner)
    make_old(first)
    third = uploaded(owner)
    assert kept(first, second, third) == [False, True, True]

    make_old(second)
    monkeypatch.setattr(images, "MAX_IMAGES", 1)
    assert upload(owner).status_code == 409
    assert kept(second, third) == [False, True]


def test_uploading_never_loads_other_pictures_or_documents(owner, monkeypatch):
    image_id = uploaded(owner)
    FormHelper(owner).publish(image_block(image_id), question())
    make_old(image_id, uploaded(owner))
    monkeypatch.setattr(images, "MAX_IMAGES", 2)
    with CaptureQueriesContext(connection) as queries:
        uploaded(owner)
    selects = [query["sql"] for query in queries if query["sql"].startswith("SELECT")]
    columns = {column for sql in selects for column in sql[7:].split(" FROM ")[0].split(", ")}
    assert columns.isdisjoint(
        {'"forms_image"."content"', '"forms_form"."draft_doc"', '"forms_formversion"."doc"'}
    )
