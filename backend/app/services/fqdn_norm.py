"""Нормализация FQDN (см. docs/02-data-model.md)."""


def normalize_fqdn(fqdn: str) -> str:
    s = fqdn.strip().rstrip(".")
    # IDN → punycode при необходимости
    try:
        labels = s.split(".")
        alabels = [label.encode("idna").decode("ascii") for label in labels if label]
        return ".".join(alabels).lower()
    except Exception:
        return s.lower()
