import pytest
from django.conf import settings as django_settings

from tests.conftest import PASSWORD, ApiClient, question
from tests.pictures import png

pytestmark = pytest.mark.django_db


def attempts(client, path, data, count):
    return [client.send("POST", path, data).status_code for _ in range(count)]


def test_login(owner, no_rate_limits):
    no_rate_limits["login"] = "3/min"
    data = {"email": "owner@example.com", "password": "wrong"}
    client = ApiClient()
    assert attempts(client, "/auth/login", data, 4) == [400, 400, 400, 429]

    data["password"] = PASSWORD
    response = client.send("POST", "/auth/login", data)
    assert response.status_code == 429
    assert response.json()["code"] == "rate_limited"
    assert client.send("GET", "/auth/me").status_code == 200


def test_demo_login_shares_the_login_limit(owner, no_rate_limits, settings):
    settings.DEMO_EMAIL = "owner@example.com"
    no_rate_limits["login"] = "2/min"
    client = ApiClient()
    assert attempts(client, "/auth/login", {}, 1) == [400]
    assert attempts(client, "/auth/demo", None, 2) == [200, 429]


def test_signup(visitor, no_rate_limits):
    no_rate_limits["signup"] = "2/hour"
    assert attempts(visitor, "/auth/signup", {}, 3) == [422, 422, 429]


def test_submission(form, no_rate_limits):
    no_rate_limits["submission"] = "2/min"
    version_id = form.publish(question(required=False))
    assert [form.submit(version_id, {}).status_code for _ in range(3)] == [201, 201, 429]


def test_upload(owner, stranger, no_rate_limits):
    no_rate_limits["upload"] = "2/hour"

    def upload(client):
        return client.generic("POST", "/api/images", png(), content_type="image/png").status_code

    assert [upload(owner), upload(owner), upload(owner)] == [201, 201, 429]
    assert upload(stranger) == 429  # the same address


@pytest.mark.parametrize(("proxies", "statuses"), [(0, [400, 429]), (1, [400, 400])])
def test_forwarded_address_counts_only_behind_a_proxy(
    owner, no_rate_limits, settings, proxies, statuses
):
    settings.REST_FRAMEWORK = {**settings.REST_FRAMEWORK, "NUM_PROXIES": proxies}
    no_rate_limits["login"] = "1/min"
    results = [
        ApiClient(headers={"X-Forwarded-For": address}).send("POST", "/auth/login", {}).status_code
        for address in ("203.0.113.1", "203.0.113.2")
    ]
    assert results == statuses


def test_a_forged_address_does_not_help_behind_a_proxy(owner, no_rate_limits, settings):
    settings.REST_FRAMEWORK = {**settings.REST_FRAMEWORK, "NUM_PROXIES": 1}
    no_rate_limits["login"] = "1/min"
    results = [
        ApiClient(headers={"X-Forwarded-For": f"{forged}, 203.0.113.1"})
        .send("POST", "/auth/login", {})
        .status_code
        for forged in ("198.51.100.1", "198.51.100.2")
    ]
    assert results == [400, 429]


def test_real_limits_are_configured():
    rates = django_settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]
    assert set(rates) == {"login", "signup", "submission", "upload"} and all(rates.values())
