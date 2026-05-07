def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_dev_login_and_me(client):
    r = client.post(
        "/api/v1/auth/dev-login",
        json={"email": "balancing@example.com"},
    )
    assert r.status_code == 200
    token = r.json()["access_token"]
    r2 = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert r2.status_code == 200
    assert "balancing_admin" in r2.json()["user"]["roles"]
