import pytest

pytestmark = pytest.mark.django_db


@pytest.fixture
def owner(django_user_model, client):
    user = django_user_model.objects.create_user("owner@example.com", "wheel-glaze-kiln")
    client.force_login(user)
    return client


def save(client, form, **body):
    return client.patch(f"/api/forms/{form['id']}", body, content_type="application/json")


def test_repeating_a_save_whose_reply_was_lost_is_not_a_conflict(owner):
    form = owner.post("/api/forms", content_type="application/json").json()
    first = save(owner, form, revision=1, title="Kiln")
    again = save(owner, form, revision=1, title="Kiln")
    assert first.status_code == again.status_code == 200
    assert again.json() == first.json()
    assert save(owner, form, revision=2, title="Kiln booking").json()["revision"] == 3


def test_a_different_save_with_an_old_revision_is_still_a_conflict(owner):
    form = owner.post("/api/forms", content_type="application/json").json()
    save(owner, form, revision=1, title="Kiln")
    assert save(owner, form, revision=1, title="Wheel").status_code == 409
    assert save(owner, form, revision=1).status_code == 409
    save(owner, form, revision=2, title="Glaze")
    assert save(owner, form, revision=1, title="Glaze").status_code == 409
