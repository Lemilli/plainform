"""Real simultaneous requests, each on its own database connection."""

import itertools
import uuid
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from django.db import connection

from forms import images
from forms.models import Form, Image, Submission
from tests.conftest import ApiClient, FormHelper, client_for, question
from tests.pictures import png

pytestmark = pytest.mark.django_db(transaction=True)
THREADS = 6


def at_once(request) -> list[int]:
    barrier = Barrier(THREADS)

    def run(_):
        try:
            barrier.wait()
            return request().status_code
        finally:
            connection.close()

    with ThreadPoolExecutor(THREADS) as pool:
        return sorted(pool.map(run, range(THREADS)))


@pytest.fixture
def form():
    return FormHelper(client_for("owner@example.com"))


def request_as(user, method, path, data):
    client = ApiClient()
    client.force_login(user)
    return lambda: client.send(method, path, data)


def test_the_same_token(form):
    version_id = form.publish(question(required=False))
    token = str(uuid.uuid4())
    statuses = at_once(lambda: form.submit(version_id, {}, token=token))
    assert statuses == [200] * (THREADS - 1) + [201]
    assert Submission.objects.count() == 1


def test_different_saves_with_the_same_revision(form):
    titles = itertools.count()

    def save():
        data = {"revision": 1, "title": f"Title {next(titles)}"}
        return request_as(form.client.user, "PATCH", f"/forms/{form.id}", data)()

    assert at_once(save) == [200] + [409] * (THREADS - 1)
    assert Form.objects.get().revision == 2


def test_the_same_save_repeated(form):
    data = {"revision": 1, "title": "x"}
    statuses = at_once(request_as(form.client.user, "PATCH", f"/forms/{form.id}", data))
    assert statuses == [200] * THREADS
    assert Form.objects.get().revision == 2  # saved once


def test_publishing(form):
    form.save(question())
    data = {"revision": form.revision}
    path = f"/forms/{form.id}/publish"
    assert at_once(request_as(form.client.user, "POST", path, data)) == [200] * THREADS
    saved = Form.objects.get()
    numbers = saved.versions.order_by("number").values_list("number", flat=True)
    assert list(numbers) == list(range(1, THREADS + 1))
    assert saved.current_version.number == THREADS


@pytest.mark.parametrize(("limit", "value"), [("MAX_IMAGES", 2), ("MAX_TOTAL_BYTES", 2500)])
def test_uploads_cannot_pass_the_limits_together(form, monkeypatch, limit, value):
    monkeypatch.setattr(images, limit, value)

    def upload():
        client = ApiClient()
        client.force_login(form.client.user)
        return client.generic("POST", "/api/images", png(size=1000), content_type="image/png")

    assert at_once(upload) == [201] * 2 + [409] * (THREADS - 2)
    assert Image.objects.count() == 2


def test_signing_up_with_the_same_email(db):
    client = ApiClient()
    data = {"email": "ana@example.com", "password": "clay-and-glaze-42"}
    statuses = at_once(lambda: client.send("POST", "/auth/signup", data))
    assert statuses == [201] + [422] * (THREADS - 1)
