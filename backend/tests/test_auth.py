import pytest
from django.conf import settings as django_settings

from accounts.models import User
from tests.conftest import PASSWORD, ApiClient

pytestmark = pytest.mark.django_db


def credentials(email="ana@example.com", password=PASSWORD):
    return {"email": email, "password": password}


def test_sign_up_log_out_and_log_in(visitor):
    assert visitor.send("GET", "/auth/me").json()["user"] is None

    response = visitor.send("POST", "/auth/signup", credentials(" Ana@Example.com "))
    assert response.status_code == 201
    user = response.json()["user"]
    assert user["email"] == "ana@example.com"
    assert visitor.send("GET", "/auth/me").json()["user"] == user

    assert visitor.send("POST", "/auth/logout").status_code == 204
    assert visitor.send("GET", "/auth/me").json()["user"] is None

    response = visitor.send("POST", "/auth/login", credentials("ANA@example.com"))
    assert response.status_code == 200
    assert response.json() == {"user": user}


@pytest.mark.parametrize(
    ("data", "field"),
    [
        (credentials(email="not-an-email"), "email"),
        (credentials(email="a" * 250 + "@example.com"), "email"),
        (credentials(password="short"), "password"),
        (credentials(password="password123"), "password"),
        ({"password": PASSWORD}, "email"),
        ({"email": "ana@example.com", "password": 12345678}, "password"),
    ],
)
def test_sign_up_rejects_bad_input(visitor, data, field):
    response = visitor.send("POST", "/auth/signup", data)
    assert response.status_code == 422
    assert response.json()["code"] == "invalid_input"
    assert list(response.json()["errors"]) == [field]
    assert not User.objects.exists()


def test_sign_up_rejects_a_taken_email_in_any_case(visitor, owner):
    response = visitor.send("POST", "/auth/signup", credentials("OWNER@example.com"))
    assert response.status_code == 422
    assert "email" in response.json()["errors"]


def test_login_does_not_reveal_whether_an_email_exists(visitor, owner):
    wrong_password = visitor.send(
        "POST", "/auth/login", credentials("owner@example.com", "wrong-password")
    )
    unknown_email = visitor.send("POST", "/auth/login", credentials("nobody@example.com"))
    assert wrong_password.status_code == unknown_email.status_code == 400
    assert wrong_password.json() == unknown_email.json()
    assert wrong_password.json()["code"] == "invalid_credentials"


@pytest.mark.parametrize("path", ["/auth/signup", "/auth/login"])
def test_sign_up_and_login_need_a_csrf_token(path, owner):
    client = ApiClient(enforce_csrf_checks=True)
    data = credentials("owner@example.com" if path == "/auth/login" else "new@example.com")

    response = client.send("POST", path, data)
    assert response.status_code == 403
    assert response.json()["code"] == "csrf_failed"

    client.send("GET", "/auth/me")
    token = client.cookies[django_settings.CSRF_COOKIE_NAME].value
    response = client.send("POST", path, data, headers={"X-CSRFToken": token})
    assert response.status_code in (200, 201)


def test_owner_changes_need_a_csrf_token(owner):
    client = ApiClient(enforce_csrf_checks=True)
    client.force_login(owner.user)
    assert client.send("POST", "/forms").json()["code"] == "csrf_failed"
    assert client.send("POST", "/auth/logout").json()["code"] == "csrf_failed"

    client.send("GET", "/auth/me")
    token = client.cookies[django_settings.CSRF_COOKIE_NAME].value
    assert client.send("POST", "/forms", headers={"X-CSRFToken": token}).status_code == 201


def test_demo_login(visitor, owner, settings):
    settings.DEMO_EMAIL = "owner@example.com"
    assert visitor.send("GET", "/auth/me").json() == {"user": None, "demo_available": True}

    response = visitor.send("POST", "/auth/demo")
    assert response.status_code == 200
    user = {"id": str(owner.user.id), "email": "owner@example.com"}
    assert response.json() == {"user": user}
    assert visitor.send("GET", "/auth/me").json() == {"user": user, "demo_available": True}


@pytest.mark.parametrize("email", ["", "missing@example.com"])
def test_demo_login_without_a_demo_account(visitor, owner, settings, email):
    settings.DEMO_EMAIL = email
    assert visitor.send("GET", "/auth/me").json() == {"user": None, "demo_available": False}
    response = visitor.send("POST", "/auth/demo")
    assert response.status_code == 404
    assert response.json()["code"] == "not_found"


def test_demo_login_needs_a_csrf_token(owner, settings):
    settings.DEMO_EMAIL = "owner@example.com"
    response = ApiClient(enforce_csrf_checks=True).send("POST", "/auth/demo")
    assert response.status_code == 403
    assert response.json()["code"] == "csrf_failed"
