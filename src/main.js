// Має бути першим імпортом: додає змінні з файлу .env у process.env
// ще до того, як інші модулі (зокрема db.js) їх прочитають.
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { Command, InvalidArgumentError } from 'commander';
import express from 'express';
import { pool } from './db.js';

// Перевіряє значення --port: ціле число від 1 до 65535.
// Повертає число, бо commander передає значення як рядок.
function parsePort(value) {
  const port = Number(value);
  if (/^\d+$/.test(value) && port >= 1 && port <= 65535) {
    return port;
  }
  throw new InvalidArgumentError('порт має бути цілим числом від 1 до 65535.');
}

const program = new Command();

program
  .name('inventory-service')
  .description('Сервіс інвентаризації')
  .requiredOption('-H, --host <address>', "адреса, на якій сервер приймає з'єднання")
  .requiredOption('-p, --port <number>', 'порт сервера', parsePort)
  .requiredOption('-d, --photo-dir <path>', 'директорія для файлів фото')
  .showHelpAfterError()
  .parse();

// --photo-dir commander перетворює на photoDir (camelCase)
const { host, port, photoDir } = program.opts();

// Відносний шлях (./photos) перетворюємо на абсолютний
const photoDirPath = path.resolve(photoDir);

// Створюємо директорію, якщо її ще немає.
// recursive: true створює й усі відсутні батьківські директорії
// і не дає помилки, якщо директорія вже існує.
fs.mkdirSync(photoDirPath, { recursive: true });

// Перевіряємо з'єднання з базою ще до запуску сервера
try {
  const { rows } = await pool.query('SELECT count(*) AS count FROM items');
  console.log(`Підключено до PostgreSQL (${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.DB_NAME}), речей у базі: ${rows[0].count}`);
} catch (err) {
  console.error(`Не вдалося підключитися до бази даних: ${err.message}`);
  process.exit(1);
}

const app = express();

// Маршрути з'являться в Частині 3. Поки що на будь-який запит
// Express відповідає стандартною сторінкою 404 «Cannot GET /...».

// В Express 5 функція з app.listen отримує помилку, якщо сервер не запустився:
// наприклад, порт уже зайнятий іншою програмою.
app.listen(port, host, (error) => {
  if (error) {
    console.error(`Не вдалося запустити сервер на ${host}:${port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`Сервер працює на http://${host}:${port}`);
  console.log(`Директорія для фото: ${photoDirPath}`);
});
