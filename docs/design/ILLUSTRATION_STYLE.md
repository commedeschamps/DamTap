# Канон сюжетных иллюстраций DamTap

Единственный художественный эталон — оригинальный hero главной страницы
[`public/images/hero-astana.webp`](../../public/images/hero-astana.webp).
Hero сохраняется в исходном виде. Этот канон заменяет направление Colored Seinen Manga.

## Художественное направление

**Modern hand-drawn anime-inspired commercial illustration with refined
semi-realistic digital rendering.**

- Сохраняй степень реализма, детализации и стилизации оригинального hero.
- Используй тонкие органичные контуры и чистое разделение объектов. Передавай
  объём через мягкую, контролируемую светотень и ясные формы.
- Сохраняй сочную, сбалансированную палитру. Зелёный и голубой остаются свежими,
  кожа — тёплой и естественной. Согласуй освещение с временем суток исходной сцены.
  Для дневных сцен ориентируйся на мягкий свет hero.
- Умеренно детализируй лицо и одежду. Рисуй волосы крупными волнистыми прядями
  с мягкими матовыми бликами. Сохраняй насыщенность цвета. Упрощай фактуру дальних планов,
  сохраняя узнаваемую архитектуру и глубину.

## Character reference

Канонический герой — молодой казахстанский студент из оригинального hero.
Сохраняй его тёмные волнистые волосы, узнаваемые черты лица, естественные
пропорции и зелёное худи. Поза и выражение лица следуют исходной сцене.
Рюкзак появляется там, где его предусматривает исходник. Внешность остальных
персонажей определяется их собственными оригинальными иллюстрациями.

## Генерация и редактирование

1. Прикладывай два отдельных изображения к каждому запросу. **Hero** задаёт
   технику и внешность уже присутствующего главного героя. **Исходный ассет**
   задаёт сюжет, персонажей, ракурс, кадрирование, позы, окружение, предметы,
   брендинг, пропорции холста и прозрачность. При расхождении содержимое
   определяет исходный ассет.
2. Переноси только технику. Сохраняй позиции и масштаб объектов. Байтерек,
   зелёные волны, пакет и остальные элементы hero появляются только там, где
   присутствуют в исходной композиции.
3. Храни пробу отдельно от действующих ассетов. Перед массовой заменой согласуй
   одну тестовую сцену на сравнении с исходником и оригинальным hero.
4. Экспортируй каждую принятую сцену отдельно в WebP или AVIF. Сохраняй
   пропорции, необходимую прозрачность и бюджет веса исходника. Текст и
   функциональные элементы интерфейса остаются в HTML. Используй точные
   бренд-ассеты DamTap. Сохраняй фотографии еды, реальные фото заведений,
   логотипы и иконки.
5. После одобрения проверь ссылки и кадрирование на телефоне, планшете и
   десктопе. Удаляй устаревшие версии после проверки использования.

## Positive prompt

> Edit the supplied scene as a focused paint-over. Use the original DamTap
> homepage hero solely for the rendering technique and the identity of the
> existing lead character. Preserve the scene source's composition, camera,
> character pose and expression, objects, background, proportions and crop.
> Match the hero's modern hand-drawn anime-inspired commercial illustration,
> refined semi-realistic digital rendering, organic fine contours, soft
> controlled shading, clear forms, natural anatomy and fresh balanced colors.
> Preserve the young man's recognizable face and dark wavy hair in his
> existing pose.

## Negative prompt

> Oil painting, impasto, heavy black manga outlines, cross-hatching,
> comic-book textures, excessively hard cel shading, glossy plastic skin,
> photorealistic or 3D rendering, overprocessed digital painting, excessive
> cinematic light, romantic anime styling, neon saturation, washed-out pastels,
> artificially cute expressions, hyper-detailed backgrounds, generic AI
> artwork, decorative effects, added objects or characters, transplanted hero
> scenery, embedded text or interface elements.

## Визуальная приёмка

- Рядом с исходной сценой проверяются сюжет, детали, ракурс, размещение героев и
  предметов, выражения лиц, контуры окружения и исходные пропорции.
- Рядом с hero проверяются узнаваемость главного героя, аккуратность линий,
  степень реализма, фактуры, мягкость теней и насыщенность.
- При целевых размерах проверяются читаемость действия, кадрирование и вес.
  Отклоняй варианты с привнесённым содержанием, глянцем, грубой обводкой,
  лишним шумом или заметным отклонением от эталона.
