# DamTap

DamTap — маркетплейс остатков еды со скидкой в Астане. Покупатель находит
предложение, бронирует порции и забирает их в заведении. Партнёры управляют
предложениями и выдачей. Администраторы рассматривают заявки, регулируют доступ
и разбирают спорные бронирования.

Next.js App Router, React, TypeScript и Tailwind CSS v4 работают поверх
модульного API на Java 17 и Spring Boot. Основная БД — PostgreSQL 17 с Flyway.
Вход делегирован OIDC-провайдеру.

## Локальный запуск

Нужны Node из [`.nvmrc`](.nvmrc), Java 17 и Docker Compose v2.

```sh
npm ci
cp .env.example .env
# Задайте локальные DB_USER и DB_PASSWORD в .env.
make dev
```

Лаунчер поднимает PostgreSQL, запускает Spring с Flyway и затем Next.js.
Откройте URL, напечатанный лаунчером. Порты по умолчанию — 3000 для Next.js,
8080 для API и 55432 для PostgreSQL. При занятом порте Next.js или API
лаунчер завершится с ошибкой. Для отдельного запуска задайте свободные
`FRONTEND_PORT` и `BACKEND_PORT`. Ctrl+C останавливает Next и Spring.
Демо-данные и операции с БД описаны в [руководстве](docs/backend/DATABASE.md#local-postgresql).

Для локальной демонстрации каталога в отдельной H2 без Docker используйте
`npm run demo`. Команда выводит адрес приложения. Для входа, бронирования и
приватных кабинетов настройте [OIDC](docs/operations/IDENTITY.md).

## Проверки

```sh
export BACKEND_URL=http://127.0.0.1:18080
make format-check
make lint
NEXT_PUBLIC_AUTH_ENABLED=false make check
make integration
npm run test:marketplace
```

`make integration` использует Docker или явно заданную одноразовую PostgreSQL.
`test:marketplace` требует локальные утилиты PostgreSQL 17, OpenSSL и Chromium.
Публичный браузерный прогон запускается через
`NEXT_PUBLIC_AUTH_ENABLED=false npm run test:integration` после сборки с
отключённым входом. [Подготовка тестовых сред](docs/frontend/TESTING.md)

## Документация

- [Архитектура API](docs/backend/ARCHITECTURE.md), [REST-контракт](docs/backend/API.md), [база данных](docs/backend/DATABASE.md) и [правила администрирования](docs/backend/ADMINISTRATION.md).
- [Frontend](docs/frontend/ARCHITECTURE.md), [интеграция](docs/frontend/API_INTEGRATION.md), [стили](docs/frontend/STYLING.md) и [производительность](docs/frontend/PERFORMANCE.md).
- [Дизайн-система](DESIGN.md), [канон иллюстраций](docs/design/ILLUSTRATION_STYLE.md) и [инструкции для агентов](AGENTS.md).
- [Проверки и CI](docs/engineering/CODE_QUALITY.md), [правила безопасности](docs/engineering/SECURITY_SCANNING.md) и [настройки staging](docs/operations/STAGING.md).
- [Roadmap](docs/ROADMAP.md), [исследование динамической цены](docs/research/DYNAMIC_PRICING.md) и [академические диаграммы](docs/pa2/diagrams/README.md).
