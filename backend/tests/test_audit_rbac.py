"""RBAC: просмотр аудита только при audit:read."""


def test_audit_forbidden_for_app_admin(client):
    r = client.post("/api/v1/auth/dev-login", json={"email": "app@example.com"})
    assert r.status_code == 200
    token = r.json()["access_token"]
    a = client.get(
        "/api/v1/audit",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert a.status_code == 403


def test_audit_ok_for_moderator(client):
    r = client.post("/api/v1/auth/dev-login", json={"email": "mod@example.com"})
    assert r.status_code == 200
    token = r.json()["access_token"]
    a = client.get(
        "/api/v1/audit",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert a.status_code == 200
    body = a.json()
    assert "items" in body
    assert isinstance(body["items"], list)


def test_audit_ok_for_duty_admin(client):
    r = client.post("/api/v1/auth/dev-login", json={"email": "duty@example.com"})
    assert r.status_code == 200
    token = r.json()["access_token"]
    a = client.get(
        "/api/v1/audit",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert a.status_code == 200
