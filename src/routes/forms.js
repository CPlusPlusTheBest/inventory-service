import path from 'node:path';
import express from 'express';
import { methodNotAllowed } from '../errors.js';

// Директорія з HTML-формами: <корінь проєкту>/public
const publicDir = path.join(import.meta.dirname, '..', '..', 'public');

// Віддає HTML-файл форми; lastModified: false — без заголовка Last-Modified,
// бо кешування й відповідей 304 в API немає
function sendForm(fileName) {
  return (req, res) => {
    res.sendFile(path.join(publicDir, fileName), { lastModified: false });
  };
}

// Маршрути HTML-форм
export function formsRouter() {
  const router = express.Router();

  router.route('/RegisterForm.html')
    .get(sendForm('RegisterForm.html'))
    .all(methodNotAllowed);

  router.route('/SearchForm.html')
    .get(sendForm('SearchForm.html'))
    .all(methodNotAllowed);

  return router;
}
