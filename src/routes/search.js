import express from 'express';
import { HttpError, methodNotAllowed, requireContentType } from '../errors.js';
import { toItemJson, findItemOr404 } from '../items.js';

// Значення прапорця includePhoto, які означають «увімкнено»:
// on надсилає браузер, true і 1 зручні для інших клієнтів
const CHECKED_VALUES = ['on', 'true', '1'];

// Маршрут форми пошуку: POST /search (тіло application/x-www-form-urlencoded: id, includePhoto)
export function searchRouter() {
  const router = express.Router();

  async function search(req, res) {
    const rawId = typeof req.body.id === 'string' ? req.body.id.trim() : '';
    if (rawId === '') {
      throw new HttpError(400, "Поле id обов'язкове: вкажіть ідентифікатор речі");
    }
    const item = await findItemOr404(rawId);
    // Вимкнений прапорець браузер не надсилає зовсім, тож поля includePhoto тоді немає
    const includePhotoUrl = CHECKED_VALUES.includes(req.body.includePhoto);
    res.json(toItemJson(item, req, { includePhotoUrl }));
  }

  router.route('/search')
    .post(requireContentType('application/x-www-form-urlencoded'), express.urlencoded(), search)
    .all(methodNotAllowed);

  return router;
}
