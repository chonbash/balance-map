"""Вычисляемый diff двух JSON-снимков (см. docs/04-api-spec.md §4.4)."""

from __future__ import annotations

from typing import Any


def _path_join(base: str, key: str | int) -> str:
    if base == "":
        return str(key)
    if isinstance(key, int):
        return f"{base}[{key}]"
    return f"{base}.{key}"


def diff_any(a: Any, b: Any, path: str) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    if type(a) != type(b) and not (isinstance(a, (int, float)) and isinstance(b, (int, float))):
        out.append(
            {
                "kind": "changed",
                "path": path or "$",
                "valueA": a,
                "valueB": b,
            }
        )
        return out
    if isinstance(a, dict) and isinstance(b, dict):
        keys = set(a) | set(b)
        for k in sorted(keys, key=lambda x: str(x)):
            p = _path_join(path, k)
            if k not in a:
                out.append({"kind": "added", "path": p, "valueB": b[k]})
            elif k not in b:
                out.append({"kind": "removed", "path": p, "valueA": a[k]})
            else:
                out.extend(diff_any(a[k], b[k], p))
        return out
    if isinstance(a, list) and isinstance(b, list):
        maxlen = max(len(a), len(b))
        for i in range(maxlen):
            p = f"{path}[{i}]" if path else f"[{i}]"
            if i >= len(a):
                out.append({"kind": "added", "path": p, "valueB": b[i]})
            elif i >= len(b):
                out.append({"kind": "removed", "path": p, "valueA": a[i]})
            else:
                out.extend(diff_any(a[i], b[i], p))
        return out
    if a != b:
        out.append({"kind": "changed", "path": path or "$", "valueA": a, "valueB": b})
    return out


def compute_diff(content_a: dict[str, Any], content_b: dict[str, Any]) -> list[dict[str, Any]]:
    return diff_any(content_a, content_b, "")
