import pg from 'pg';

// Пул з'єднань з PostgreSQL: тримає кілька відкритих з'єднань
// і по черзі видає їх запитам, щоб не підключатися щоразу заново.
// Налаштування беруться зі змінних середовища (файл .env).
export const pool = new pg.Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

// Якщо обірветься з'єднання, яке зараз не використовується (наприклад,
// базу перезапустили), pg повідомить про це подією 'error'.
// Без обробника ця подія завершила б увесь сервер.
pool.on('error', (err) => {
  console.error("Помилка з'єднання з базою даних:", err.message);
});
