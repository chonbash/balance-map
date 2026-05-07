# 02. Модель данных (ER)

## 1. Назначение

Логическая и физическая модель БД: сущности, поля, ограничения, индексы, связь с RBAC и workflow.

**Словарь статусов версии:** `draft`, `pending_review`, `needs_rework`, `approved`, `rejected`, `applied`.

**Зафиксировано:** статус **`archived`** для версий **не вводим** (см. [`03-workflows-state-machine.md`](03-workflows-state-machine.md)).

---

## 2. Бизнес-инварианты


| Инвариант                | Реализация                                                                                      |
| ------------------------ | ----------------------------------------------------------------------------------------------- |
| Уникальность карты       | `(ris_code, fqdn_normalized, port)` UNIQUE; `fqdn_normalized = lower(trim(fqdn))`               |
| Версионирование          | У каждой карты монотонный `version_number`; неизменяемый контент после `submit` кроме черновика |
| Нельзя apply без approve | FK/проверка: `apply` только если существует решение `approved` для данной версии                |
| FQDN                     | Не допускаются **wildcard**-имена (`*`, `*.example.com` и т.п.); валидация на уровне правил и при сохранении. |
| IDN                      | Хранение в **punycode** (ASCII); ввод/отображение — по UX (см. [`08-validation-dictionaries.md`](08-validation-dictionaries.md)). |
| Нормализация FQDN        | Удаление **trailing dot** перед вычислением `fqdn_normalized`. |


**Риски:** дубли при параллельном создании карт — транзакция + retry; неверная нормализация IDN — дубли или ложные конфликты уникальности.

**Зафиксировано:** допустимые метки и форма FQDN — **только по RFC** для имён DNS-хостов (и **IDN** через punycode, см. выше); символы и формы вне RFC — **недопустимы**. **Wildcard** (`*`, `*.example.com` и т.п.) — **не допускаются** (согласовано со строкой таблицы про FQDN).

**Зафиксировано:** несколько карт с одним FQDN и **разными портами** в одном RIS допускается.

---

## 3. ER-диаграмма (логическая)

```mermaid
erDiagram
  User ||--o{ UserRole : has
  Role ||--o{ UserRole : grants
  Role ||--o{ RolePermission : has
  Permission ||--o{ RolePermission : granted_by
  User ||--o{ AccessScope : scoped
  BalancingMap ||--o{ BalancingMapVersion : versions
  BalancingMapVersion ||--o| ApprovalRequest : may_have
  ApprovalRequest ||--o{ ReviewDecision : decisions
  ReviewDecision ||--o{ ReviewRemark : contains
  ValidationRule }o--|| Dictionary : optional_ref
  Dictionary ||--o{ DictionaryItem : items
  User ||--o{ AuditLog : acts
```



---

## 4. Сущности

### 4.1 User


| Поле         | Тип           | Nullable | Описание               |
| ------------ | ------------- | -------- | ---------------------- |
| id           | UUID / BIGINT | NO       | PK                     |
| external_sub | VARCHAR(255)  | NO       | subject из IdP, UNIQUE |
| email        | VARCHAR(320)  | YES      | UNIQUE там, где заполнен (в PostgreSQL несколько `NULL` допустимы в UNIQUE) |
| display_name | VARCHAR(255)  | YES      |                        |
| is_active    | BOOLEAN       | NO       | default true           |
| created_at   | TIMESTAMPTZ   | NO       |                        |
| updated_at   | TIMESTAMPTZ   | NO       |                        |


**Индексы:** `uq_user_external_sub`; опционально частичный уникальный индекс на `email` WHERE NOT NULL (SQLite 3.31+ / PostgreSQL).

**Инвариант:** обязателен **`external_sub`** из IdP; **email не обязателен** (профиль может не содержать почту).

**Риски:** восстановление пользователя по email невозможно без email — опора только на `sub`.

**Зафиксировано:** в целевом IdP в prod **email обязательным не станет**; поле `User.email` остаётся **nullable**, отдельная миграция на NOT NULL **не планируется**.

---

### 4.2 Role


| Поле        | Тип          | Nullable   |
| ----------- | ------------ | ---------- |
| id          | BIGINT       | NO         |
| code        | VARCHAR(64)  | NO, UNIQUE |
| name        | VARCHAR(128) | NO         |
| description | TEXT         | YES        |


**Роли (коды):** см. матрицу в §5.

---

### 4.3 Permission


| Поле | Тип          | Nullable   |
| ---- | ------------ | ---------- |
| id   | BIGINT       | NO         |
| code | VARCHAR(128) | NO, UNIQUE |


См. `04-api-spec.md` / матрицу §5 в этом документе.

---

### 4.4 UserRole (совмещение ролей)


| Поле    | Тип     | Nullable |
| ------- | ------- | -------- |
| user_id | FK User | NO       |
| role_id | FK Role | NO       |


**PK:** `(user_id, role_id)`.

---

### 4.5 AccessScope (RIS scope)


| Поле     | Тип         | Nullable |
| -------- | ----------- | -------- |
| id       | BIGINT      | NO       |
| user_id  | FK User     | NO       |
| ris_code | VARCHAR(32) | NO       |


**UNIQUE:** `(user_id, ris_code)`.

**Индекс:** `ix_scope_ris_code`.

**Политика visibility (зафиксировано):**

- **Просмотр** карт (`maps:list` / `maps:read`): наличие или отсутствие строк в `AccessScope` **не ограничивает** — при праве роли пользователь **может просматривать любые карты** (все RIS). **Создание, изменение контента, submit, apply** и другие операции записи — только в разрешённых RIS согласно `AccessScope` и матрице §5 (где для роли не задан иной глобальный порядок).
- В `ris_code` значение **`*`** — только у **`balancing_admin`** (все RIS); у остальных ролей **`*` не использовать**.

**Риски:** чтение всех RIS без выданного scope — согласовать с политикой ИБ; при необходимости — аудит просмотров (см. §5).

**Зафиксировано:** отдельного read-only списка «образцовых» карт для пользователей **без** scope **нет**.

---

### 4.6 BalancingMap


| Поле            | Тип          | Nullable |
| --------------- | ------------ | -------- |
| id              | UUID         | NO       |
| ris_code        | VARCHAR(32)  | NO       |
| fqdn            | VARCHAR(253) | NO       |
| fqdn_normalized | VARCHAR(253) | NO       |
| port            | INTEGER      | NO       |
| created_at      | TIMESTAMPTZ  | NO       |
| created_by      | FK User      | NO       |
| updated_at      | TIMESTAMPTZ  | NO       |
| deleted_at      | TIMESTAMPTZ  | YES (soft-delete; `NULL` — активна) |


**UNIQUE:** `(ris_code, fqdn_normalized, port)` среди **активных** карт (`deleted_at IS NULL`); в БД — **частичный уникальный индекс** (partial unique index).

**Нормализация:** перед записью — trim, снятие trailing `.`, `lower` → `fqdn_normalized`; для Unicode-доменов — преобразование в punycode для хранения и уникальности.

**Риски:** пользователь вводит лейбл в Unicode, в БД punycode — в UI показывать согласованно.

**Зафиксировано:** корпоративный allowlist TLD **не используем в v1** — **базовая проверка формата FQDN** + **минимальный denylist** опасных/служебных зон; при появлении официального списка от DNS/ИБ — усиление валидации.

---

### 4.7 BalancingMapVersion


| Поле           | Тип                | Nullable |
| -------------- | ------------------ | -------- |
| id             | UUID               | NO       |
| map_id         | FK BalancingMap    | NO       |
| version_number | INTEGER            | NO       |
| status         | ENUM VersionStatus | NO       |
| content        | JSON               | NO       |
| schema_version | VARCHAR(16)        | NO       |
| created_at     | TIMESTAMPTZ        | NO       |
| created_by     | FK User            | NO       |
| submitted_at   | TIMESTAMPTZ        | YES      |
| approved_at    | TIMESTAMPTZ        | YES      |
| applied_at     | TIMESTAMPTZ        | YES      |
| work_ticket    | VARCHAR(32)        | YES      |


**UNIQUE:** `(map_id, version_number)`.

**Индексы:** `(map_id, status)`, `(status, submitted_at)`.

Одно поле `content JSON` + `schema_version`.

**Риски:** отчёты по отдельным полям карты в SQL ограничены; **полноценные выборки по полям внутри JSON** — после перехода на **PostgreSQL** (JSONB + индексы/GIN при необходимости) или через выгрузку/warehouse.

**Зафиксировано:** регулярные CSV-выгрузки для отчётности на SQLite **пока не нужны** (при появлении требований — отдельное решение).

---

### 4.8 ApprovalRequest


| Поле       | Тип                    | Nullable |
| ---------- | ---------------------- | -------- |
| id         | UUID                   | NO       |
| version_id | FK BalancingMapVersion | NO       |
| status     | ENUM pending/closed    | NO       |
| created_at | TIMESTAMPTZ            | NO       |


Одна активная заявка на версию в `pending_review`.

---

### 4.9 ReviewDecision


| Поле                | Тип                        | Nullable |
| ------------------- | -------------------------- | -------- |
| id                  | UUID                       | NO       |
| approval_request_id | FK                         | NO       |
| decision            | ENUM approve/reject/rework | NO       |
| actor_id            | FK User                    | NO       |
| comment             | TEXT                       | YES      |
| created_at          | TIMESTAMPTZ                | NO       |


---

### 4.10 ReviewRemark


| Поле               | Тип          | Nullable |
| ------------------ | ------------ | -------- |
| id                 | UUID         | NO       |
| review_decision_id | FK           | NO       |
| field_path         | VARCHAR(512) | YES      |
| text               | TEXT         | NO       |


---

### 4.11 ValidationRule


| Поле          | Тип                                   | Nullable   |
| ------------- | ------------------------------------- | ---------- |
| id            | UUID                                  | NO         |
| code          | VARCHAR(64)                           | NO, UNIQUE |
| name          | VARCHAR(255)                          | NO         |
| type          | ENUM required/regex/range/cross_field | NO         |
| severity      | ENUM block/crit/warn                  | NO         |
| config        | JSON                                  | NO         |
| applies_at    | JSON                                  | NO         |
| dictionary_id | FK Dictionary                         | YES        |
| is_active     | BOOLEAN                               | NO         |
| priority      | INTEGER                               | NO         |


---

### 4.12 Dictionary, DictionaryItem

**Dictionary:** id, code (UNIQUE), name, version, updated_at.

**DictionaryItem:** id, dictionary_id, key, value, sort_order, is_active, meta JSON.

---

### 4.13 AuditLog


| Поле        | Тип          | Nullable |
| ----------- | ------------ | -------- |
| id          | BIGINT       | NO       |
| ts          | TIMESTAMPTZ  | NO       |
| actor_id    | FK User      | NO       |
| action      | VARCHAR(64)  | NO       |
| entity_type | VARCHAR(64)  | NO       |
| entity_id   | VARCHAR(64)  | NO       |
| payload     | JSON         | YES      |
| ip          | VARCHAR(45)  | YES      |
| user_agent  | VARCHAR(512) | YES      |


**Индекс:** `(entity_type, entity_id, ts DESC)`.

**Retention:** срок хранения записей **прикладного аудита** бизнес-действий (`AuditLog`) — **5 лет** (реализация — архивация/пурж по job).

**Риски:** рост таблицы — партиционирование в PostgreSQL на этапе миграции.

**Зафиксировано:** события пишутся в БД (`AuditLog`); **выгрузка журнала для ИБ** (**основание**, **формат**) **отложена** — до отдельных требований ИБ/заказчика.

**Зафиксировано:** **инфраструктурные / технические логи** (K8s, nginx, приложение) — **retention 7 дней** (неделя), не сливать срок с прикладным аудитом; детали — политика площадки/SIEM.

**Классификация данных в картах (рабочая гипотеза для ТЗ):** **справочная информация**; окончательно — согласование с ИБ при вводе в эксплуатацию.

---

## 5. Матрица прав (Role × Action × Scope)


| Действие                   | balancing_admin | moderator | app_admin | duty_admin | Scope                          |
| -------------------------- | --------------- | --------- | --------- | ---------- | ------------------------------ |
| maps:list / read           | +               | +         | +         | +          | **Просмотр любых карт** при `+`; `AccessScope` **не** режет чтение, только операции записи (ниже) |
| maps:create                | +               | —         | +         | —          | create только в своём RIS      |
| maps:edit draft            | +               | —         | +         | —          | по RIS карты                   |
| maps:submit                | +               | —         | +         | —          | по RIS                         |
| maps:approve/reject/rework | +               | +         | —         | —          | **глобально все карты** (см. примечание) |
| maps:apply/rollback        | +               | —         | —         | +          | по RIS (`duty_admin`); `balancing_admin` — полный доступ |
| users:manage               | +               | —         | —         | —          | глобально                      |
| rules/dict:manage          | +               | —         | —         | —          | глобально                      |
| audit:read                 | +               | +         | —         | +          | фильтр по сущностям scope      |


**Зафиксированная политика видимости карт:**

- **Просмотр:** у всех ролей с `+` в строке `maps:list / read` — **любые карты**; пустой `AccessScope` **не** скрывает каталог и карточку.
- **`app_admin`:** **редактирование и создание** — только в рамках своего RIS-scope; **просмотр** — без ограничения по scope.
- **`duty_admin`:** **apply/rollback** — в пределах scope (см. строку таблицы); **просмотр** — любые карты.
- **`balancing_admin`**, **`moderator`:** **просмотр** — все карты; **`balancing_admin`** — apply/rollback **без** ограничения scope (аварийный контур — в регламенте эксплуатации).

**Отсутствие строк в `AccessScope`:** не запрещает **чтение**; **запись** по-прежнему только там, где матрица и scope это требуют (см. §4.5).

**Риски:** широкие права `balancing_admin` и глобальная видимость модератора — строгий аудит и минимизация числа учёток.

**Зафиксировано:** отдельное журналирование **просмотра** карты (в дополнение к событиям изменения) **не требуется**.

---

## 6. Пример SQLAlchemy 2.x (укрупнённо)

```python
from datetime import datetime
from sqlalchemy import String, Integer, ForeignKey, UniqueConstraint, MetaData, DateTime
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship
from sqlalchemy.dialects.sqlite import JSON as SQLITE_JSON
import uuid

class Base(DeclarativeBase):
    metadata = MetaData()

class User(Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    external_sub: Mapped[str] = mapped_column(String(255), unique=True)
    email: Mapped[str | None] = mapped_column(String(320), unique=True, nullable=True)
    is_active: Mapped[bool] = mapped_column(default=True)
    roles: Mapped[list["UserRole"]] = relationship(back_populates="user")
    scopes: Mapped[list["AccessScope"]] = relationship(back_populates="user")

class Role(Base):
    __tablename__ = "roles"
    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(64), unique=True)

class UserRole(Base):
    __tablename__ = "user_roles"
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), primary_key=True)
    role_id: Mapped[int] = mapped_column(ForeignKey("roles.id"), primary_key=True)
    user: Mapped["User"] = relationship(back_populates="roles")

class AccessScope(Base):
    __tablename__ = "access_scopes"
    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    ris_code: Mapped[str] = mapped_column(String(32))
    user: Mapped["User"] = relationship(back_populates="scopes")
    __table_args__ = (UniqueConstraint("user_id", "ris_code", name="uq_user_ris"),)

class BalancingMap(Base):
    __tablename__ = "balancing_maps"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    ris_code: Mapped[str] = mapped_column(String(32))
    fqdn: Mapped[str] = mapped_column(String(253))
    fqdn_normalized: Mapped[str] = mapped_column(String(253))
    port: Mapped[int] = mapped_column(Integer())
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    __table_args__ = (
        # в миграции: partial unique WHERE deleted_at IS NULL
        UniqueConstraint("ris_code", "fqdn_normalized", "port", name="uq_map_identity"),
    )

class BalancingMapVersion(Base):
    __tablename__ = "balancing_map_versions"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    map_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("balancing_maps.id"))
    version_number: Mapped[int] = mapped_column(Integer())
    status: Mapped[str] = mapped_column(String(32))
    content: Mapped[dict] = mapped_column(SQLITE_JSON)  # JSONB в PostgreSQL
    schema_version: Mapped[str] = mapped_column(String(16))
```

---

## 7. Риски (документ целиком)


| Риск                    | Митигация                                     |
| ----------------------- | --------------------------------------------- |
| Миграция JSON schema    | Alembic data migration + `schema_version`     |
| Производительность JSON | GIN в PG при необходимости; индексы по map_id |


---

## 8. Зафиксированные решения (ранее открытые вопросы)

1. **`ris_code`** (в картах и в `AccessScope`, кроме зарезервированного `*`): номер ИС + опционально **`_` + подсистема** (пример: `1111_11`); одна логическая ИС может иметь **несколько RIS** через разные «хвосты». Валидация и OpenAPI: `^\d+(_\d+)?$` (без нескольких `_` в одном коде).
2. **Карты (`BalancingMap`):** **soft-delete** — поле `deleted_at` (см. §4.6); списки и API по умолчанию не возвращают удалённые, кроме явного сценария администрирования/восстановления (если будет в API).
