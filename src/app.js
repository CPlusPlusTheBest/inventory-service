import express from 'express';
import { notFound, errorHandler } from './errors.js';
import { formsRouter } from './routes/forms.js';
import { inventoryRouter } from './routes/inventory.js';
import { searchRouter } from './routes/search.js';
import { docsRouter } from './routes/docs.js';

// Створює застосунок Express з усіма маршрутами.
// photoDir — абсолютний шлях до директорії з фото.
export function createApp({ photoDir }) {
  const app = express();

  // Не додаємо до відповідей ETag: кешування й відповідей 304 в API немає
  app.set('etag', false);

  // Журнал запитів: метод, адреса, код відповіді й тривалість
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - start} мс)`);
    });
    next();
  });

  // Маршрути
  app.use(formsRouter());
  app.use(inventoryRouter({ photoDir }));
  app.use(searchRouter());
  app.use(docsRouter());

  // Жоден маршрут не підійшов — 404; будь-яка помилка — у єдиному форматі
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
