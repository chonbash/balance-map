# 05. Безопасность, аутентификация и авторизация

## 1. Термины

- **AuthN:** подтверждение личности (OIDC / LDAP).
- **AuthZ:** RBAC + RIS-scope на backend.
- **JWT access:** короткоживущий токен для API.
- **JWT refresh:** долгоживущий, ротация, отзыв.

**Риски:** хранение refresh в localStorage — XSS (при выбранном BFF не применяется).

**Зафиксировано:** refresh — **httpOnly cookie** на стороне BFF; детали политики TTL/ротации — см. §3.

---

## 2. Рекомендуемый вариант: OAuth2/OIDC + PKCE

| Параметр | Рекомендация |
|----------|--------------|
| Flow | authorization_code + PKCE (S256) |
| Client | confidential (**BFF**); не public SPA с секретом в браузере |
| Tokens | access JWT (aud, iss, exp, sub, roles claim опционально); refresh — opaque или JWT |

**Плюсы:** стандарт IdP, MFA на стороне IdP.  
**Минусы:** нужен redirect URI whitelist.

### Альтернатива: LDAP bind + JWT-сессии

| Плюсы | Минусы |
|-------|--------|
| Прямой каталог | Нет MFA без доработок; пароли не для SPA |

**Риски:** LDAP bind из SPA запрещён — только backend.

---

## 3. JWT (access / refresh)

| Параметр | Рекомендуемое значение | Примечание |
|----------|------------------------|------------|
| access TTL | 5–15 мин | синхронизация с IdP |
| refresh TTL | 8–24 ч | политика организации |
| rotation | refresh one-time use | новый refresh при каждом refresh |
| revoke | blacklist jti / версия user в БД | при logout, компрометации |

**Claims (access):** `sub`, `email`, `iat`, `exp`, `jti`; роли **не обязательно** в JWT — можно загружать из БД на `/auth/me` и кэшировать.

| Подход | Плюсы | Минусы |
|--------|-------|--------|
| Роли в JWT | меньше запросов к БД | stale после смены ролей |
| Роли в БД | актуальность | +1 запрос или кэш Redis |

**Риски:** слишком длинный access — окно угона.

**Зафиксировано:** обязательный **mTLS до API не вводим** — **OAuth/JWT** + сетевая изоляция контура.

---

## 4. RBAC + RIS-scope enforcement

| Слой | Действие |
|------|----------|
| FastAPI dependency | `require_permission("maps:write")` |
| Сервис | `assert_ris_in_scope(user, map.ris_code)` |
| Исключение | `balancing_admin` — полный доступ к админ-операциям |

**403:** если scope не покрывает `ris_code` карты.

**Риски:** забытая проверка в новом endpoint — чеклист в code review + тесты.

**Зафиксировано:** неуспешные **403** — только **технические логи** (nginx/приложение), **не** прикладной бизнес-`AuditLog`.

---

## 5. OWASP baseline

| Область | Мера |
|---------|------|
| Input validation | pydantic v2 + бизнес-валидация |
| SQLi | SQLAlchemy ORM, параметризация |
| XSS | React escaping; CSP для SPA |
| CORS | whitelist origin prod; без `*` с credentials |
| Rate limit | nginx limit_req + лимит login/refresh на backend |
| Secure headers | HSTS, X-Content-Type-Options, frame-ancestors |
| CSRF | для cookie-based refresh — SameSite=strict/lax + CSRF token |
| Secrets | env / vault, не в git |

**Риски:** misconfigured CORS.

**Зафиксировано:** отдельный **WAF** перед nginx на старте **не закладываем** — **nginx + rate limit**; корпоративный периметр — по мере появления.

---

## 6. Аудит и логирование

| Событие | Уровень |
|---------|---------|
| login success/fail | INFO / WARN |
| role change | INFO + audit row |
| apply / rollback | INFO + audit |
| validation rule change | INFO + audit |

**Маскирование:** не логировать refresh token, пароли, полные мониторинг-строки с секретами.

| Данные | Действие |
|--------|----------|
| Authorization header | `Bearer ***` |
| Email | допустимо в audit по политике |
| content JSON | truncate / hash для debug |

**Риски:** логи попадают в SIEM с PII — согласовать.

**Зафиксировано:** технические логи — модель **Kubernetes** (stdout/stderr → сбор агентом, retention по политике платформы/SIEM), не файловая ротация на ВМ как основная схема.

---

## 7. Риски (документ целиком)

| Риск | Митигация |
|------|-----------|
| Token theft | короткий access, refresh rotation, secure cookie |
| Privilege escalation | роли только из БД при каждом критичном действии (опция) |

---

## 8. Зафиксированные решения (документ целиком)

1. **FIPS** для криптографии — **не требуется** в v1.
2. **Корпоративный Vault** для ключей JWT — **не требуется**; секреты — **Kubernetes Secrets** / механизм площадки.
