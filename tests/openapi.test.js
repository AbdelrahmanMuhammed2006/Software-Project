const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');
const spec = require('../src/docs/openapi.json');
const routeModules = [
  { file: 'publicRoutes.js', prefix: '' },
  { file: 'userRoutes.js', prefix: '/user' },
  { file: 'mechanicRoutes.js', prefix: '/mechanic' },
  { file: 'adminRoutes.js', prefix: '/admin' },
  { file: 'eventRoutes.js', prefix: '/events' }
];

function getRegisteredRoutes() {
  const routes = [];
  for (const { file, prefix } of routeModules) {
    const source = fs.readFileSync(path.join(root, 'src', 'routes', file), 'utf8');
    const expression = /router\.(get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]/gi;
    for (const match of source.matchAll(expression)) {
      const routePath = match[2].replace(/:([A-Za-z0-9_]+)/g, '{$1}');
      routes.push({
        method: match[1].toLowerCase(),
        path: `/api/v1${prefix}${routePath}`
      });
    }
  }
  return routes;
}

test('OpenAPI documents every versioned Express route registration', () => {
  const routes = getRegisteredRoutes();
  assert.equal(routes.length, 61);
  for (const { method, path: routePath } of routes) {
    const operation = spec.paths[routePath]?.[method];
    assert.ok(operation, `Missing OpenAPI operation: ${method.toUpperCase()} ${routePath}`);
    const expectedParameters = [...routePath.matchAll(/\{([^}]+)\}/g)].map((match) => match[1]);
    const documentedParameters = (operation.parameters || [])
      .filter((parameter) => parameter.in === 'path' && parameter.required)
      .map((parameter) => parameter.name);
    assert.deepEqual(documentedParameters, expectedParameters, `Path parameters for ${routePath}`);
  }
});

test('OpenAPI lists verified production and local servers plus health paths', () => {
  assert.deepEqual(
    spec.servers.map((server) => server.url),
    ['https://orvba-web.onrender.com', 'http://localhost:3000']
  );
  assert.ok(spec.paths['/api/health']?.get);
  assert.ok(spec.paths['/api/v1/health']?.get);
  assert.ok(spec.paths['/api/v1/openapi.json']?.get);
});
