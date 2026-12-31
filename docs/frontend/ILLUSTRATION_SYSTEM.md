# Единый персонаж и система иллюстраций DamTap

## Каноническая серия

[Художественный канон](../design/ILLUSTRATION_STYLE.md) определяет правила
генерации и приёмки. Оригинальный `hero-astana.webp` используется как эталон
техники и героя. Для каждого обновления ImageGen также получает исходник
соответствующей сцены. Утверждённая проба 404 показывает характер мягкой
светотени, который применяется к остальной серии.

| Экран                  | Ассеты из `public/images`                                             |
| ---------------------- | --------------------------------------------------------------------- |
| Главная                | `hero-astana.webp` · оригинал                                         |
| Каталог                | `catalogue-pickup.webp` · прозрачность                                |
| Как работает DamTap    | `journey-discover.webp`, `journey-details.webp`, `journey-enjoy.webp` |
| Баннер для заведений   | `business-closing-time.webp`                                          |
| Вход и регистрация     | `auth-promenade.webp`, `auth-bakery.webp`                             |
| Пустое избранное и 404 | `mascot-favorites.webp`, `mascot-not-found.webp`                      |

Сцены экспортируются в WebP с исходными размерами. Знак на пакетах берётся
из отдельного бренд-ассета. В аккаунте и кабинете партнёра нет собственных
сюжетных растров. Следующие разделы описывают исторические версии, включая
пути к ассетам, доступным в прежних ревизиях Git.

## Сцены главной страницы от 14 декабря 2026 года

Для трёх шагов используются `journey-discover.webp`, `journey-details.webp` и `journey-enjoy.webp` (1942 × 809). Образ персонажа взят из `hero-astana.webp`. В баннере для заведений владелец пекарни размещает предложения перед закрытием (`public/images/business-closing-time.webp`, 1672 × 941). Знак на пакете загружается отдельно из `public/brand/damtap-symbol-192.png`.

После замены удалены старые сцены discover, details и business с метаданными. Каталог по-прежнему использует `mascot-favorites.webp`.

## Архив предыдущей версии от 11 декабря 2026 года

В репозитории интегрированы четыре новые сцены с персонажем из `public/images/hero-detailed.webp`. Hero и предоставленный логотип сохранены без изменений. Тексты, порядок секций и действия интерфейса сохранены.

## Иллюстрации и оптимизация

Генерация: встроенный OpenAI Imagegen, с hero в качестве визуального референса в каждом запросе. Для бизнес-сцены прежняя иллюстрация дополнительно использовалась как референс продавца и взаимодействия. Персонаж: тёмные волнистые волосы, тёплый оттенок кожи, зелёный худи, тёмные лямки рюкзака. Общие признаки: аниме-рисовка, мягкие живописные тени, дневное освещение, зелёно-бирюзово-голубая палитра. Надписи внутри иллюстраций отсутствуют; пиктограммы телефона условные.

| Новый ассет в public/images | Назначение / заменённый файл                     | Размер     | PNG до оптимизации, байт | WebP после, байт |
| --------------------------- | ------------------------------------------------ | ---------- | -----------------------: | ---------------: |
| mascot-discover.webp        | Выбор еды / step-1.webp                          | 960 × 640  |                2 048 875 |          102 954 |
| mascot-details.webp         | Детали самовывоза / step-2.webp                  | 960 × 640  |                2 221 185 |          102 890 |
| mascot-favorites.webp       | Избранное / step-3.webp                          | 960 × 640  |                2 261 995 |          121 420 |
| mascot-business.webp        | Передача пакета в пекарне / business-banner.webp | 1440 × 960 |                2 447 381 |          212 592 |
| **Всего**                   |                                                  |            |            **8 979 436** |      **539 856** |

Конвертация через Sharp: WebP, quality 84, effort 6, сохранение пропорций 3:2. Уменьшение относительно исходных PNG — 94%. Четыре прежние иллюстрации занимали 420 778 байт: новые детальные сцены больше на 119 078 байт. Уменьшение всего публичного набора обеспечено удалением неиспользуемых ассетов: 4 669 928 → 4 233 000 байт, экономия 436 928 байт (9,4%). Суммы публичного набора включают изображения и WOFF2, исключают JSON и лицензии.

Полные запросы, референс, параметры оптимизации и отдельный запрос исправления телефона сохранены в соседних `mascot-*.webp.json`. Первая генерация содержала объективы задней камеры на экране телефона; перед интеграцией это исправлено Imagegen. Отклонённая версия не включена в приложение. Исходные PNG остались в служебном каталоге генератора; приложению нужны только оптимизированные WebP из репозитория.

## Изменённые компоненты

- `components/HowItWorks.tsx`: три новых статических импорта, актуальные русские alt, blur-превью, sizes по реальной ширине трёх колонок и мобильной миниатюры 112 px.
- `components/BusinessBanner.tsx`: новый статический импорт, alt с зелёным худи, blur-превью, sizes с максимальной шириной 600 px.
- `components/Catalogue.tsx`: повторное использование mascot-favorites.webp в пустом избранном; декоративный alt остаётся пустым. Дубликат файла не создан.
- `app/globals.css`: на 768–1023 px бизнес-сцена использует object-fit: contain. Это сохраняет обоих персонажей в узкой половине секции. Свободное пространство показывает существующий фон секции. Остальные размеры и композиция секции сохранены.

Статические импорты дают Next Image исходные размеры и превью. Fill размещён в существующих контейнерах с зарезервированной геометрией; у карточек aspect-ratio 3:2, на телефоне 1:1, у мобильного бизнес-блока 2:1. Ленивая загрузка сохранена. Все названия и объяснения остаются HTML-текстом. Новые цвета, токены, анимации и клиентские зависимости не добавлены.

## Аудит ассетов и удаление

Проверены все публичные изображения, шрифты и три App Router metadata-иконки. SHA-256 проверка не обнаружила побайтовых дубликатов в public. Проверены статические импорты, строковые пути, CSS url(), маппинг `lib/offer-images.ts`, категории каталога, backend seed, fixtures, API-пути и manifest. Graphify подтвердил использование HowItWorks и BusinessBanner в HomeExperience. Для растровых файлов граф не содержит достаточных import edges, поэтому удаление дополнительно проверено поиском по исходникам.

Удалены после замены импортов:

- `public/images/step-1.webp`, `step-2.webp`, `step-3.webp`, `business-banner.webp` и четыре соседних JSON.

Удалены как неиспользуемые приложением:

- `public/images/category-bakery.webp`, `category-dairy.webp`, `category-drinks.webp`, `category-fruits.webp`, `category-groceries.webp`, `category-meat.webp`, `category-ready.webp` и семь соседних JSON. Текущие категории используют фотографии из `images/food`, а не эти старые рисунки.
- `public/images/leaves-tl.webp` и его JSON: CSS и компоненты их не используют; листья hero уже находятся внутри канонической иллюстрации.
- `public/images/hero.webp.json`: метаданные отсутствующего прежнего hero, не относящиеся к hero-detailed.webp.

Итого удалено 12 растров и 13 JSON. Добавлены четыре WebP и четыре JSON. Все 32 оставшихся публичных изображения/шрифта имеют ссылки из исходников. Три иконки `app/icon.png`, `app/apple-icon.png`, `app/favicon.ico` сохранены по соглашениям Next.js. Все 20 фотографий еды сохранены: они нужны динамическим предложениям и статическому маппингу. Точные растровые брендовые файлы и четыре Manrope WOFF2 сохранены. Логотип размером 276 740 байт и hero 376 702 байта не перекодированы в рамках этой задачи. Референсные паки design сохранены. После завершения иллюстраций по явному запросу пользователя удалён ненужный локальный graphify-out (188 файлов, около 6,3 МБ); /graphify-out/ добавлен в .gitignore. В public нет временных генераций и старых вариантов персонажа.

Машинные результаты: [аудит ссылок и SHA-256](../../output/playwright/illustrations/asset-audit.json), [инвентарь до](../../output/playwright/illustrations/asset-inventory-before.json), [инвентарь после](../../output/playwright/illustrations/asset-inventory-after.json), [список удалённых файлов](../../output/playwright/illustrations/deleted-assets.json).

## Визуальная проверка

Реальное приложение `http://127.0.0.1:3000`, Chromium, Playwright CLI. Встроенный браузер не предоставил доступных сессий; использован установленный локальный Chromium. Проверены 375, 390, 768, 1024, 1440 и 1920 px. На каждой ширине сохранены полная главная, секция шагов и бизнес-секция до и после. Дополнительно сохранено пустое избранное на 390 и 1440 px. Всего 40 PNG.

[Интерактивное сравнение до/после](../../output/playwright/illustrations/review.html) позволяет переключать ширину. Файлы проверки находятся в игнорируемом output; для передачи другому человеку нужно приложить каталог illustrations целиком.

| Ширина | Как работает — до / после                                                                                                               | Для бизнеса — до / после                                                                                                                      |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 375    | [до](../../output/playwright/illustrations/before/steps-375.png) / [после](../../output/playwright/illustrations/after/steps-375.png)   | [до](../../output/playwright/illustrations/before/business-375.png) / [после](../../output/playwright/illustrations/after/business-375.png)   |
| 390    | [до](../../output/playwright/illustrations/before/steps-390.png) / [после](../../output/playwright/illustrations/after/steps-390.png)   | [до](../../output/playwright/illustrations/before/business-390.png) / [после](../../output/playwright/illustrations/after/business-390.png)   |
| 768    | [до](../../output/playwright/illustrations/before/steps-768.png) / [после](../../output/playwright/illustrations/after/steps-768.png)   | [до](../../output/playwright/illustrations/before/business-768.png) / [после](../../output/playwright/illustrations/after/business-768.png)   |
| 1024   | [до](../../output/playwright/illustrations/before/steps-1024.png) / [после](../../output/playwright/illustrations/after/steps-1024.png) | [до](../../output/playwright/illustrations/before/business-1024.png) / [после](../../output/playwright/illustrations/after/business-1024.png) |
| 1440   | [до](../../output/playwright/illustrations/before/steps-1440.png) / [после](../../output/playwright/illustrations/after/steps-1440.png) | [до](../../output/playwright/illustrations/before/business-1440.png) / [после](../../output/playwright/illustrations/after/business-1440.png) |
| 1920   | [до](../../output/playwright/illustrations/before/steps-1920.png) / [после](../../output/playwright/illustrations/after/steps-1920.png) | [до](../../output/playwright/illustrations/before/business-1920.png) / [после](../../output/playwright/illustrations/after/business-1920.png) |

Проверены узнаваемость персонажа, единая рисовка и освещение, читаемость действия, положение лиц и телефонов в мобильных миниатюрах, сохранение продавца, загрузка через Next Image, пустое избранное и мобильная навигация. На всех шести ширинах нет горизонтального переполнения, битых изображений и pageerror. Оба участника бизнес-сцены видны на всех ширинах.

[Результаты проверки браузера](../../output/playwright/illustrations/browser-validation.json) включают PerformanceObserver. В пяти размерах CLS нулевой или практически нулевой; на 375 px зарегистрирован сдвиг header-city 0,000404. На 1440 px зарегистрирован отдельный сдвиг подвала 0,17417 при загрузке страницы. Узлы новых иллюстраций не указаны источниками сдвигов. Причина сдвига подвала в этой задаче не установлена; стабильность всей страницы не заявляется полностью проверенной. Изменение загрузки данных и общих секций потребовало бы отдельного исследования.

## Проверки качества

| Команда / проверка                                    | Результат                                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`                                        | PASS, без предупреждений                                                                                                                                                                                                                                                                      |
| `BACKEND_URL=http://127.0.0.1:8080 npm run typecheck` | PASS                                                                                                                                                                                                                                                                                          |
| `npm test`                                            | PASS, 36 тестов                                                                                                                                                                                                                                                                               |
| `BACKEND_URL=http://127.0.0.1:8080 npm run build`     | PASS, webpack production build в отдельной временной копии исходников с теми же node_modules; работающий dev-сервер не останавливался                                                                                                                                                         |
| `make backend`                                        | PASS вне песочницы: 80 тестов, Spotless, Enforcer, SpotBugs/FindSecBugs, PMD/CPD, архитектурные проверки и coverage                                                                                                                                                                           |
| `BACKEND_URL=http://127.0.0.1:8080 make check`        | PASS после запрошенной пользователем очистки Graphify: repository gate без находок, backend verify, typecheck, lint, 36 frontend-тестов и production build. Первый запуск до очистки блокировали 11 generic-api-key находок в graphify-out/cache/stat-index.json; правила сканера не менялись |
| Impeccable mechanical detector                        | PASS, пустой список замечаний для изменённых компонентов и CSS                                                                                                                                                                                                                                |
| `git diff --check`                                    | PASS                                                                                                                                                                                                                                                                                          |
| Проверка браузера                                     | Шесть размеров, без битых изображений, переполнения и ошибок выполнения; ограничение CLS описано выше                                                                                                                                                                                         |

Первый typecheck без BACKEND_URL завершился штатной ошибкой конфигурации production, затем успешно повторён с origin. Первый backend-запуск в песочнице упал из-за невозможности self-attach Mockito/Byte Buddy; полный gate повторён вне песочницы и прошёл. PostgreSQL integration не запускался: изменения касаются только ассетов и их отображения, пользовательские базы не использовались.

Логи: [lint](../../output/playwright/illustrations/lint.log), [typecheck](../../output/playwright/illustrations/typecheck.log), [frontend tests](../../output/playwright/illustrations/tests.log), [build](../../output/playwright/illustrations/build.log), [backend](../../output/playwright/illustrations/backend.log), [make check](../../output/playwright/illustrations/make-check.log).

Использованы Imagegen, Graphify, Impeccable, Frontend Design, Vercel React Best Practices, Playwright и [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md). Отдельных установленных Superpowers и Next.js development skills не найдено; новые навыки и зависимости не устанавливались.

## Оставшиеся ограничения

- Блокировка repository gate устранена удалением ненужного Graphify-кэша по запросу пользователя; полный make check прошёл без обходов и ослабления правил.
- Единичный сдвиг подвала требует отдельной диагностики; см. измерения выше.
- На планшете вокруг бизнес-изображения виден фон секции: это сознательный выбор полного отображения сцены вместо обрезания персонажей.
- Генерация сохраняет узнаваемость, но не гарантирует пиксельную идентичность лица между ракурсами. Визуальная проверка четырёх сцен выполнена по каноническому hero.
- Impeccable сообщил, что .impeccable/design.json старее DESIGN.md. Это существующий дрейф служебного контекста; при необходимости команда document обновит sidecar. Файлы дизайн-контекста не менялись.

Существующие пользовательские изменения Makefile, README.md, package.json и scripts/dev.mjs сохранены и включены в подготовку коммита по последующему запросу пользователя. Очистка, коммит и push текущей ветки явно разрешены пользователем. Дополнительный лог полного gate после очистки: [make-check-after-cleanup.log](../../output/playwright/illustrations/make-check-after-cleanup.log).
