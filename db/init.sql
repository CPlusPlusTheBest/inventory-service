-- Скрипт ініціалізації бази даних.
-- PostgreSQL виконує його лише один раз: коли запускається з порожнім томом даних.

CREATE TABLE items (
    -- Ідентифікатор формує сама база: 1, 2, 3, ...
    -- GENERATED ALWAYS не дає задати id вручну навіть через SQL.
    id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    -- Назва обов'язкова, до 200 символів і не може складатися лише з пробілів.
    name           varchar(200) NOT NULL CHECK (btrim(name) <> ''),

    -- Опис необов'язковий: якщо його не передали, зберігаємо порожній рядок.
    description    varchar(2000) NOT NULL DEFAULT '',

    -- Саме фото лежить файлом на диску, а в базі — лише ім'я файлу та його тип.
    -- NULL в обох полях означає, що фото ще немає.
    photo_filename varchar(100) UNIQUE,
    photo_mime     varchar(20) CHECK (photo_mime IN ('image/jpeg', 'image/png', 'image/gif', 'image/webp')),

    -- Час створення і останньої зміни запису встановлює сервер.
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),

    -- Ім'я файлу і тип задаються разом: або обидва є, або обох немає.
    CONSTRAINT photo_fields_together CHECK ((photo_filename IS NULL) = (photo_mime IS NULL))
);
