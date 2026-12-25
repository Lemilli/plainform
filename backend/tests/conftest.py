import json
import uuid

import pytest
from django.core.cache import cache
from django.test import Client
from rest_framework.throttling import SimpleRateThrottle

from accounts.models import User

PASSWORD = "clay-and-glaze-42"
DEFAULT_DESIGN = {"accent": "green", "background": "white", "font": "plain", "layout": "page"}
NIGHT_DESIGN = {"accent": "violet", "background": "night", "font": "mono", "layout": "steps"}


class ApiClient(Client):
    """Sends and expects JSON."""

    def send(self, method: str, path: str, data=None, **extra):
        body = "" if data is None else json.dumps(data)
        return self.generic(method, f"/api{path}", body, content_type="application/json", **extra)


@pytest.fixture(autouse=True)
def no_rate_limits(monkeypatch):
    rates = dict.fromkeys(SimpleRateThrottle.THROTTLE_RATES)
    monkeypatch.setattr(SimpleRateThrottle, "THROTTLE_RATES", rates)
    cache.clear()
    return rates


@pytest.fixture(autouse=True)
def fast_passwords(settings):
    settings.PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]


def client_for(email: str) -> ApiClient:
    client = ApiClient()
    client.user = User.objects.create_user(email, PASSWORD)
    client.force_login(client.user)
    return client


@pytest.fixture
def owner(db) -> ApiClient:
    return client_for("owner@example.com")


@pytest.fixture
def stranger(db) -> ApiClient:
    return client_for("stranger@example.com")


@pytest.fixture
def visitor(db) -> ApiClient:
    return ApiClient()


def question(kind="short_text", title="Your name", labels=(), **attrs) -> dict:
    """Option ids are 'o1', 'o2' and so on, in the order of `labels`."""
    options = [{"id": f"o{n}", "label": label} for n, label in enumerate(labels, start=1)]
    return {
        "type": "question",
        "attrs": {
            "id": str(uuid.uuid4()),
            "kind": kind,
            "required": True,
            "placeholder": "",
            "options": options,
            **attrs,
        },
        **({"content": [{"type": "text", "text": title}]} if title else {}),
    }


def document(*blocks) -> dict:
    return {"type": "doc", "content": list(blocks)}


class FormHelper:
    """Drives one form through the API, the way the frontend does."""

    def __init__(self, client: ApiClient):
        self.client = client
        body = client.send("POST", "/forms").json()
        self.id, self.public_id, self.revision = body["id"], body["public_id"], body["revision"]

    def save(self, *blocks, title="Feedback", **fields):
        draft = {"title": title, "draft_doc": document(*blocks), **fields}
        data = {"revision": self.revision, **draft}
        response = self.client.send("PATCH", f"/forms/{self.id}", data)
        assert response.status_code == 200, response.content
        self.revision = response.json()["revision"]
        return response.json()

    def publish(self, *blocks, **kwargs) -> str:
        """Saves and publishes, and returns the version id."""
        self.save(*blocks, **kwargs)
        data = {"revision": self.revision}
        response = self.client.send("POST", f"/forms/{self.id}/publish", data)
        assert response.status_code == 200, response.content
        return self.public()["version_id"]

    def public(self) -> dict:
        return ApiClient().send("GET", f"/public/forms/{self.public_id}").json()

    def set_open(self, is_open: bool):
        data = {"is_open": is_open}
        return self.client.send("POST", f"/forms/{self.id}/availability", data)

    def submit(self, version_id, answers, client=None, **extra):
        data = {"version_id": version_id, "token": str(uuid.uuid4()), "answers": answers, **extra}
        path = f"/public/forms/{self.public_id}/submissions"
        return (client or ApiClient()).send("POST", path, data)

    def responses(self, page=1) -> dict:
        return self.client.send("GET", f"/forms/{self.id}/responses?page={page}").json()

    def summary(self) -> dict:
        response = self.client.send("GET", f"/forms/{self.id}/summary")
        assert response.status_code == 200, response.content
        return response.json()


@pytest.fixture
def form(owner) -> FormHelper:
    return FormHelper(owner)
