"""Подготовка контента версии к submit (обязательные meta-поля из ValidationRule seed)."""

from __future__ import annotations

from starlette.testclient import TestClient


def ensure_version_ready_for_submit(
    client: TestClient,
    headers: dict[str, str],
    map_id: str,
    version_id: str,
) -> None:
    r = client.get(f"/api/v1/maps/{map_id}/versions/{version_id}", headers=headers)
    assert r.status_code == 200, r.text
    body = r.json()
    content = body["content"]
    lock_version = body.get("lock_version")
    meta = content.setdefault("meta", {})
    meta.update(
        {
            "tzDate": "2025-01-01",
            "author": "Тест Пользователь",
            "contourPurpose": "Тестовое назначение",
            "systemName": "Тестовая система",
        }
    )
    patch_body: dict = {"content": content}
    if lock_version is not None:
        patch_body["lock_version"] = lock_version
    pr = client.patch(
        f"/api/v1/maps/{map_id}/versions/{version_id}",
        headers=headers,
        json=patch_body,
    )
    assert pr.status_code == 200, pr.text
