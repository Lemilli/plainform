def test_health_does_not_use_the_database(client):
    # No django_db marker: this fails if the view opens a connection.
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"ok": True}
