import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { HttpError } from './errors.js';

// Найбільший дозволений розмір фото — 5 МБ
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;

// Підтримувані формати і «магічні байти», з яких починається файл кожного з них.
// Тип визначаємо за вмістом, бо Content-Type і назву файлу задає клієнт — їм не можна довіряти.
const IMAGE_TYPES = [
  { mime: 'image/jpeg', ext: 'jpg', matches: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  { mime: 'image/png', ext: 'png', matches: (bytes) => bytes.toString('latin1', 1, 4) === 'PNG' && bytes[0] === 0x89 },
  { mime: 'image/gif', ext: 'gif', matches: (bytes) => ['GIF87a', 'GIF89a'].includes(bytes.toString('latin1', 0, 6)) },
  { mime: 'image/webp', ext: 'webp', matches: (bytes) => bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP' },
];

// Повертає тип зображення ({ mime, ext }) або null, якщо файл не JPEG, PNG, GIF чи WebP
function detectImageType(bytes) {
  if (bytes.length < 12) {
    return null;
  }
  return IMAGE_TYPES.find((type) => type.matches(bytes)) ?? null;
}

// multer розбирає тіло multipart/form-data: текстові поля кладе в req.body,
// а файл з поля photo — у req.file (вміст тримає в пам'яті, req.file.buffer)
const parseMultipart = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_SIZE, files: 1 },
}).single('photo');

// Middleware: запускає multer і перетворює його помилки на HttpError з потрібним кодом
export function uploadPhoto(req, res, next) {
  parseMultipart(req, res, (err) => {
    if (!err) {
      next();
    } else if (err.code === 'LIMIT_FILE_SIZE') {
      next(new HttpError(413, 'Фото завелике: максимум 5 МБ'));
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
      next(new HttpError(400, 'Очікується один файл у полі photo'));
    } else {
      next(new HttpError(400, `Некоректне тіло multipart/form-data: ${err.message}`));
    }
  });
}

// Зберігає фото в директорію під новим випадковим ім'ям і повертає { filename, mime }.
// Якщо файл не є зображенням — 400.
export async function savePhoto(photoDir, bytes) {
  const type = detectImageType(bytes);
  if (!type) {
    throw new HttpError(400, 'Файл не є зображенням: підтримуються JPEG, PNG, GIF і WebP');
  }
  const filename = `${crypto.randomUUID()}.${type.ext}`;
  await fs.writeFile(path.join(photoDir, filename), bytes);
  return { filename, mime: type.mime };
}

// Видаляє файл фото; якщо файлу вже немає — нічого не робить
export async function deletePhoto(photoDir, filename) {
  try {
    await fs.unlink(path.join(photoDir, filename));
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error(`Не вдалося видалити файл фото ${filename}: ${err.message}`);
    }
  }
}
