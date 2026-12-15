import express from 'express';
import { pool } from '../db.js';
import { methodNotAllowed, requireContentType } from '../errors.js';
import { toItemJson, validateName, validateDescription, findItemOr404 } from '../items.js';
import { uploadPhoto, savePhoto, deletePhoto } from '../photos.js';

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

  // Таблиця маршрутів: для кожного шляху — дозволені методи,
  // а останнім .all() відповідає 405 на всі інші
  router.route('/inventory')
    .get(listItems)
    .post(requireContentType('multipart/form-data'), uploadPhoto, createItem)
    .all(methodNotAllowed);

  router.route('/inventory/:id')
    .get(loadItem, getItem)
    .all(methodNotAllowed);

  return router;
}
