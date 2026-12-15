import path from 'node:path';
import express from 'express';
import { pool } from '../db.js';
import { HttpError, methodNotAllowed, requireContentType } from '../errors.js';
import { toItemJson, validateName, validateDescription, findItemOr404 } from '../items.js';
import { uploadPhoto, savePhoto, deletePhoto } from '../photos.js';

// Поля, які клієнт може змінити через PATCH, і поля, які формує лише сервер
const EDITABLE_FIELDS = ['name', 'description'];
const SERVER_FIELDS = ['id', 'photoUrl', 'createdAt', 'updatedAt'];

// Маршрути ресурсу «річ»: /inventory, /inventory/{id}, /inventory/{id}/photo.
// photoDir — директорія, де лежать файли фото.
export function inventoryRouter({ photoDir }) {
  const router = express.Router();

  // GET /inventory — перелік усіх речей
  async function listItems(req, res) {
    const { rows } = await pool.query('SELECT * FROM items ORDER BY id');
    res.json(rows.map((row) => toItemJson(row, req)));
  }

  // POST /inventory — реєстрація речі (тіло multipart/form-data: name, description, photo)
  async function createItem(req, res) {
    const name = validateName(req.body.name);
    const description = req.body.description === undefined ? '' : validateDescription(req.body.description);
    // Фото необов'язкове; якщо його надіслали, зберігаємо файл ще до запису в базу
    const photo = req.file ? await savePhoto(photoDir, req.file.buffer) : null;
    try {
      const { rows } = await pool.query(
        `INSERT INTO items (name, description, photo_filename, photo_mime)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [name, description, photo?.filename ?? null, photo?.mime ?? null],
      );
      const item = rows[0];
      res.status(201).location(`/inventory/${item.id}`).json(toItemJson(item, req));
    } catch (err) {
      // Запис у базу не вдався — видаляємо щойно збережений файл, щоб він не лишився без власника
      if (photo) {
        await deletePhoto(photoDir, photo.filename);
      }
      throw err;
    }
  }

  // Middleware для шляхів з {id}: знаходить річ і кладе її в req.item; якщо речі немає — 404
  async function loadItem(req, res, next) {
    req.item = await findItemOr404(req.params.id);
    next();
  }

  // GET /inventory/{id} — інформація про одну річ
  function getItem(req, res) {
    res.json(toItemJson(req.item, req));
  }

  // PATCH /inventory/{id} — зміна назви та/або опису (тіло application/json)
  async function updateItem(req, res) {
    const changes = req.body;
    if (typeof changes !== 'object' || changes === null || Array.isArray(changes)) {
      throw new HttpError(400, "Тіло запиту має бути JSON-об'єктом");
    }
    for (const field of Object.keys(changes)) {
      if (SERVER_FIELDS.includes(field)) {
        throw new HttpError(400, `Поле ${field} формує сервер, його не можна змінити`);
      }
      if (!EDITABLE_FIELDS.includes(field)) {
        throw new HttpError(400, `Невідоме поле ${field}; змінити можна лише name і description`);
      }
    }
    if (Object.keys(changes).length === 0) {
      throw new HttpError(400, 'Передайте хоча б одне з полів: name, description');
    }
    // null означає «не змінювати»: COALESCE у запиті тоді лишає старе значення
    const name = 'name' in changes ? validateName(changes.name) : null;
    const description = 'description' in changes ? validateDescription(changes.description) : null;
    const { rows } = await pool.query(
      `UPDATE items
       SET name = COALESCE($2, name),
           description = COALESCE($3, description),
           updated_at = now()
       WHERE id = $1
       RETURNING *`,
      [req.item.id, name, description],
    );
    res.json(toItemJson(rows[0], req));
  }

  // DELETE /inventory/{id} — видалення речі разом із файлом її фото
  async function deleteItem(req, res) {
    // RETURNING повертає ім'я файлу фото з рядка, який щойно видалили
    const { rows } = await pool.query('DELETE FROM items WHERE id = $1 RETURNING photo_filename', [req.item.id]);
    // Запису в базі вже немає — видаляємо і файл фото, якщо він був
    if (rows[0]?.photo_filename) {
      await deletePhoto(photoDir, rows[0].photo_filename);
    }
    res.status(204).end();
  }

  // GET /inventory/{id}/photo — саме фото речі
  function sendPhoto(req, res, next) {
    const { photo_filename: filename, photo_mime: mime } = req.item;
    if (!filename) {
      throw new HttpError(404, `У речі ${req.item.id} ще немає фото`);
    }
    // Content-Type — справжній тип зображення, визначений під час завантаження:
    // за ним браузер показує фото на сторінці, а не пропонує завантажити файл.
    // nosniff забороняє браузеру вгадувати тип за вмістом.
    const options = {
      lastModified: false,
      headers: { 'Content-Type': mime, 'X-Content-Type-Options': 'nosniff' },
    };
    res.sendFile(path.join(photoDir, filename), options, (err) => {
      if (err) {
        next(err.code === 'ENOENT' ? new HttpError(404, `Файл фото речі ${req.item.id} не знайдено`) : err);
      }
    });
  }

  // PUT /inventory/{id}/photo — заміна фото (тіло multipart/form-data з файлом photo)
  async function replacePhoto(req, res) {
    if (!req.file) {
      throw new HttpError(400, 'Файл фото не передано (очікується поле photo)');
    }
    const photo = await savePhoto(photoDir, req.file.buffer);
    let result;
    try {
      result = await pool.query(
        `UPDATE items
         SET photo_filename = $2, photo_mime = $3, updated_at = now()
         WHERE id = $1
         RETURNING *`,
        [req.item.id, photo.filename, photo.mime],
      );
    } catch (err) {
      await deletePhoto(photoDir, photo.filename);
      throw err;
    }
    // Нове фото вже записане в базу — старий файл більше не потрібен
    const oldFilename = req.item.photo_filename;
    if (oldFilename) {
      await deletePhoto(photoDir, oldFilename);
    }
    // 200 — фото замінено; 201 — фото раніше не було, тепер воно створене
    res.status(oldFilename ? 200 : 201).json(toItemJson(result.rows[0], req));
  }

  // Таблиця маршрутів: для кожного шляху — дозволені методи,
  // а останнім .all() відповідає 405 на всі інші
  router.route('/inventory')
    .get(listItems)
    .post(requireContentType('multipart/form-data'), uploadPhoto, createItem)
    .all(methodNotAllowed);

  router.route('/inventory/:id')
    .get(loadItem, getItem)
    .patch(requireContentType('application/json'), loadItem, express.json(), updateItem)
    .delete(loadItem, deleteItem)
    .all(methodNotAllowed);

  router.route('/inventory/:id/photo')
    .get(loadItem, sendPhoto)
    .put(requireContentType('multipart/form-data'), loadItem, uploadPhoto, replacePhoto)
    .all(methodNotAllowed);

  return router;
}
