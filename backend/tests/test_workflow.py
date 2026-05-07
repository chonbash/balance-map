"""Интеграция: карта → submit → approve → apply (RBAC)."""

import pytest

from tests.helpers_submit import ensure_version_ready_for_submit


@pytest.fixture
def token_app(client):
    r = client.post("/api/v1/auth/dev-login", json={"email": "app@example.com"})
    assert r.status_code == 200
    return r.json()["access_token"]


@pytest.fixture
def token_mod(client):
    r = client.post("/api/v1/auth/dev-login", json={"email": "mod@example.com"})
    assert r.status_code == 200
    return r.json()["access_token"]


@pytest.fixture
def token_duty(client):
    r = client.post("/api/v1/auth/dev-login", json={"email": "duty@example.com"})
    assert r.status_code == 200
    return r.json()["access_token"]


def test_create_map_forbidden_wrong_ris(client, token_app):
    """app_admin не может создать карту вне scope."""
    r = client.post(
        "/api/v1/maps",
        headers={"Authorization": f"Bearer {token_app}"},
        json={"ris_code": "9999", "fqdn": "a.example.com", "port": 443},
    )
    assert r.status_code == 403


def test_happy_path_submit_approve_apply(client, token_app, token_mod, token_duty):
    r = client.post(
        "/api/v1/maps",
        headers={"Authorization": f"Bearer {token_app}"},
        json={"ris_code": "1000", "fqdn": "svc.example.com", "port": 443},
    )
    assert r.status_code == 201
    map_id = r.json()["id"]
    rv = client.get(
        f"/api/v1/maps/{map_id}/versions",
        headers={"Authorization": f"Bearer {token_app}"},
    )
    assert rv.status_code == 200
    vid = rv.json()["items"][0]["id"]
    ensure_version_ready_for_submit(
        client,
        {"Authorization": f"Bearer {token_app}"},
        map_id,
        vid,
    )
    rs = client.post(
        f"/api/v1/maps/{map_id}/versions/{vid}/submit",
        headers={"Authorization": f"Bearer {token_app}"},
    )
    assert rs.status_code == 204, rs.text
    ra = client.post(
        f"/api/v1/maps/{map_id}/versions/{vid}/approve",
        headers={"Authorization": f"Bearer {token_mod}"},
    )
    assert ra.status_code == 204, ra.text
    rap = client.post(
        f"/api/v1/maps/{map_id}/versions/{vid}/apply",
        headers={"Authorization": f"Bearer {token_duty}"},
        json={"work_ticket": "TICKET-0123456789"},
    )
    assert rap.status_code == 204, rap.text
    rv2 = client.get(
        f"/api/v1/maps/{map_id}/versions",
        headers={"Authorization": f"Bearer {token_duty}"},
    )
    assert rv2.status_code == 200
    applied_row = next(x for x in rv2.json()["items"] if x["id"] == vid)
    assert applied_row["status"] == "applied"
    assert applied_row["work_ticket"] == "TICKET-0123456789"
    assert applied_row["applied_at"] is not None
    assert applied_row.get("rejected_kind") in (None, "")
    # повторный apply — idempotent
    rap2 = client.post(
        f"/api/v1/maps/{map_id}/versions/{vid}/apply",
        headers={"Authorization": f"Bearer {token_duty}"},
        json={"work_ticket": "TICKET-0123456789"},
    )
    assert rap2.status_code == 204


def test_new_draft_inherits_content_from_applied_version(client, token_app, token_mod, token_duty):
    headers_app = {"Authorization": f"Bearer {token_app}"}
    headers_mod = {"Authorization": f"Bearer {token_mod}"}
    headers_duty = {"Authorization": f"Bearer {token_duty}"}

    created = client.post(
        "/api/v1/maps",
        headers=headers_app,
        json={"ris_code": "1000", "fqdn": "inherit.example.com", "port": 443},
    )
    assert created.status_code == 201
    map_id = created.json()["id"]

    versions = client.get(f"/api/v1/maps/{map_id}/versions", headers=headers_app)
    assert versions.status_code == 200
    base_version_id = versions.json()["items"][0]["id"]

    base_detail = client.get(
        f"/api/v1/maps/{map_id}/versions/{base_version_id}",
        headers=headers_app,
    )
    assert base_detail.status_code == 200
    base_content = base_detail.json()["content"]
    base_content["routingRules"] = [{"name": "rule-1", "enabled": True}]
    base_content["meta"]["fqdn"] = "inherit.example.com"
    base_content.setdefault("meta", {}).update(
        {
            "tzDate": "2025-01-01",
            "author": "Тест Пользователь",
            "contourPurpose": "Тестовое назначение",
            "systemName": "Тестовая система",
        }
    )

    patched = client.patch(
        f"/api/v1/maps/{map_id}/versions/{base_version_id}",
        headers=headers_app,
        json={"content": base_content},
    )
    assert patched.status_code == 200

    submitted = client.post(
        f"/api/v1/maps/{map_id}/versions/{base_version_id}/submit",
        headers=headers_app,
    )
    assert submitted.status_code == 204

    approved = client.post(
        f"/api/v1/maps/{map_id}/versions/{base_version_id}/approve",
        headers=headers_mod,
    )
    assert approved.status_code == 204

    applied = client.post(
        f"/api/v1/maps/{map_id}/versions/{base_version_id}/apply",
        headers=headers_duty,
        json={"work_ticket": "TICKET-1111111111"},
    )
    assert applied.status_code == 204

    new_version = client.post(
        f"/api/v1/maps/{map_id}/versions",
        headers=headers_app,
        json={},
    )
    assert new_version.status_code == 201
    new_version_id = new_version.json()["id"]

    new_version_detail = client.get(
        f"/api/v1/maps/{map_id}/versions/{new_version_id}",
        headers=headers_app,
    )
    assert new_version_detail.status_code == 200
    assert new_version_detail.json()["content"] == base_content
