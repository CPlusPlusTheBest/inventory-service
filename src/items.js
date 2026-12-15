import { pool } from './db.js';
import { HttpError } from './errors.js';

const NAME_MAX_LENGTH = 200;
const DESCRIPTION_MAX_LENGTH = 2000;

// Рядок таблиці items → JSON для клієнта (Item).
// includePhotoUrl: false — без поля photoUrl (так відповідає пошук без прапорця).
export function toItemJson(row, req, { includePhotoUrl = true } = {}) {
  const item = { id: row.id, name: row.name, description: row.description };
  if (includePhotoUrl) {
    // Повна адреса фото: протокол і хост з портом беремо із самого запиту,
    // тож посилання правильне, хоч би як клієнт звертався до сервера
    item.photoUrl = row.photo_filename ? `${req.protocol}://${req.get('host')}/inventory/${row.id}/photo` : null;
  }
  item.createdAt = row.created_at;
  item.updatedAt = row.updated_at;
  return item;
}

// Назва: обов'язковий рядок, не порожній після обрізання пробілів, до 200 символів
export function validateName(value) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, "Назва (поле name) обов'язкова і не може бути порожньою");
  }
  const name = value.trim();
  if (name.length > NAME_MAX_LENGTH) {
    throw new HttpError(400, `Назва задовга: максимум ${NAME_MAX_LENGTH} символів`);
  }
  return name;
}

// Опис: рядок до 2000 символів (може бути порожнім)
export function validateDescription(value) {
  if (typeof value !== 'string') {
    throw new HttpError(400, 'Опис (поле description) має бути рядком');
  }
  const description = value.trim();
  if (description.length > DESCRIPTION_MAX_LENGTH) {
    throw new HttpError(400, `Опис задовгий: максимум ${DESCRIPTION_MAX_LENGTH} символів`);
  }
  return description;
}

// Шукає річ за ідентифікатором зі шляху чи форми; якщо її немає — 404.
// Ідентифікатор, що не є цілим додатним числом (у межах integer PostgreSQL), теж дає 404:
// такої речі просто не існує.
export async function findItemOr404(rawId) {
  const id = Number(rawId);
  if (/^[1-9]\d{0,9}$/.test(rawId) && id <= 2147483647) {
    // $1 — параметр запиту: значення передається окремо від тексту SQL,
    // тому дані від клієнта ніколи не склеюються з запитом
    const { rows } = await pool.query('SELECT * FROM items WHERE id = $1', [id]);
    if (rows.length > 0) {
      return rows[0];
    }
  }
  throw new HttpError(404, `Річ з ідентифікатором ${rawId} не знайдено`);
}
