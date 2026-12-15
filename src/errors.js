import http from 'node:http';

// Помилка з кодом стану HTTP. Її кидають маршрути, а errorHandler
// перетворює на відповідь у єдиному форматі.
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Middleware для маршрутів, що приймають тіло: пропускає запит далі,
// лише якщо Content-Type збігається з очікуваним, інакше — 415.
export function requireContentType(type) {
  return (req, res, next) => {
    if (req.is(type)) {
      next();
    } else {
      next(new HttpError(415, `Тіло запиту має бути у форматі ${type}`));
    }
  };
}

// Останній обробник кожного шляху: метод не підтримується — 405.
// req.route.methods містить методи, для яких на цьому шляху є обробники;
// з них складаємо заголовок Allow.
export function methodNotAllowed(req, res, next) {
  const allowed = Object.keys(req.route.methods)
    .filter((method) => method !== '_all')
    .map((method) => method.toUpperCase());
  // HEAD Express обробляє автоматично для кожного GET
  if (allowed.includes('GET')) {
    allowed.splice(allowed.indexOf('GET') + 1, 0, 'HEAD');
  }
  res.set('Allow', allowed.join(', '));
  next(new HttpError(405, `Метод ${req.method} не підтримується для ${req.path}; дозволені: ${allowed.join(', ')}`));
}

// Запит не підійшов до жодного маршруту — такого шляху немає
export function notFound(req, res, next) {
  next(new HttpError(404, `Шлях ${req.path} не існує`));
}

// Обробник помилок: Express розпізнає його за чотирма параметрами.
// Усі помилки відповідають однаковим JSON: { status, error, message }.
export function errorHandler(err, req, res, next) {
  let status = 500;
  let message = 'Внутрішня помилка сервера';

  if (err instanceof HttpError) {
    status = err.status;
    message = err.message;
  } else if (err.type === 'entity.parse.failed') {
    // express.json() не зміг розібрати тіло
    status = 400;
    message = 'Тіло запиту не є коректним JSON';
  } else if (err.type === 'entity.too.large') {
    // тіло більше за ліміт express.json() або express.urlencoded()
    status = 413;
    message = 'Тіло запиту завелике: максимум 100 КБ';
  } else if (err.status >= 400 && err.status < 500) {
    // інші помилки розбору тіла зі своїм кодом (наприклад, непідтримуване кодування)
    status = err.status;
    message = err.message;
  }

  if (status === 500) {
    console.error(err);
  }
  // Якщо відповідь уже почала надсилатися (наприклад, файл фото),
  // змінити її не можна — Express сам закриє з'єднання
  if (res.headersSent) {
    return next(err);
  }
  res.status(status).json({ status, error: http.STATUS_CODES[status], message });
}
