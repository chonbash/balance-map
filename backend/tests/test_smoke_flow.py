"""Минимальный сквозной сценарий: карта → submit → запись в аудите (без полного apply)."""

from tests.helpers_submit import ensure_version_ready_for_submit


def test_smoke_submit_creates_audit_entry(client):
    r = client.post("/api/v1/auth/dev-login", json={"email": "app@example.com"})
    assert r.status_code == 200
    token = r.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    m = client.post(
        "/api/v1/maps",
        headers=headers,
        json={"ris_code": "1000", "fqdn": "smoke.example.com", "port": 443},
    )
    assert m.status_code == 201
    map_id = m.json()["id"]

    rv = client.get(f"/api/v1/maps/{map_id}/versions", headers=headers)
    assert rv.status_code == 200
    vid = rv.json()["items"][0]["id"]

    ensure_version_ready_for_submit(client, headers, map_id, vid)

    sub = client.post(
        f"/api/v1/maps/{map_id}/versions/{vid}/submit",
        headers=headers,
    )
    assert sub.status_code == 204

    mod = client.post("/api/v1/auth/dev-login", json={"email": "mod@example.com"})
    assert mod.status_code == 200
    mod_token = mod.json()["access_token"]
    audit = client.get(
        "/api/v1/audit",
        headers={"Authorization": f"Bearer {mod_token}"},
        params={"limit": 50, "action": "version.submit"},
    )
    assert audit.status_code == 200
    items = audit.json()["items"]
    assert any(x.get("entity_id") == vid for x in items)
