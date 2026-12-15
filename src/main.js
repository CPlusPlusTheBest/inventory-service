import fs from 'node:fs';
import path from 'node:path';
import { Command, InvalidArgumentError } from 'commander';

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

console.log(`Адреса: ${host}, порт: ${port}, директорія для фото: ${photoDirPath}`);
