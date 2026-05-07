"""Минимальная структура content карты (совместимо с legacy schema.js)."""


def default_map_content() -> dict:
    return {
        "documentType": "f5_balancing_tz",
        "schemaVersion": "1.0",
        "meta": {"risCode": "", "fqdn": "", "port": None},
        "environment": {},
        "virtualServers": [],
        "balancingOptions": {},
        "pools": {"members": []},
        "monitors": {"items": []},
        "routingRules": [],
        "trafficModificationRules": [],
    }
