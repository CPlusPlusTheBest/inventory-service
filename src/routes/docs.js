import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { methodNotAllowed } from '../errors.js';

// Специфікація OpenAPI, написана вручну за таблицею API з README
const spec = YAML.parse(fs.readFileSync(path.join(import.meta.dirname, '..', 'openapi.yaml'), 'utf8'));

// Маршрути документації: сторінка Swagger UI за адресою /docs/
export function docsRouter() {
  const router = express.Router();

  // Статичні файли Swagger UI (CSS і JavaScript).
  // Запит /docs без «/» у кінці цей middleware переадресовує на /docs/ (301).
  router.use('/docs', swaggerUi.serve);

  // Сама сторінка документації
  router.route('/docs')
    .get(swaggerUi.setup(spec, { customSiteTitle: 'Сервіс інвентаризації — API' }))
    .all(methodNotAllowed);

  return router;
}
