import test from 'node:test';
import assert from 'node:assert/strict';
import { asyncHandler } from '../src/shared/middleware/asyncHandler.js';
import { wrapRouteHandlers } from '../src/shared/utils/routeHandlers.js';
import { mountAuthenticatedModuleRoutes, mountPublicApiRoutes } from '../src/routes.js';
import authRoutes from '../src/modules/auth/auth.routes.js';
import customerRoutes from '../src/modules/customers/customer.routes.js';
import trustRoutes from '../src/modules/trust-levels/trustLevel.routes.js';
import creditRoutes from '../src/modules/credit-management/credit.routes.js';
import legacyCreditRoutes from '../src/modules/credit-management/legacy.routes.js';
import paymentRoutes from '../src/modules/payments/payment.routes.js';
import saleRoutes from '../src/modules/sales/sale.routes.js';
import dashboardRoutes from '../src/modules/dashboard/dashboard.routes.js';
import analyticsRoutes from '../src/modules/dashboard/legacy.routes.js';
import reportRoutes from '../src/modules/reports/report.routes.js';
import * as customers from '../src/modules/customers/index.js';
import * as credits from '../src/modules/credit-management/index.js';
import * as payments from '../src/modules/payments/index.js';
import * as sales from '../src/modules/sales/index.js';
import * as trustLevels from '../src/modules/trust-levels/index.js';

test('async route failures are forwarded to the shared error middleware', async () => {
  const failure = new Error('database unavailable');
  let forwarded;
  const handler = asyncHandler(async () => { throw failure; });
  await handler({}, {}, error => { forwarded = error; });
  assert.equal(forwarded, failure);
});

test('domain handler maps wrap every exported controller function', async () => {
  const handlers = wrapRouteHandlers({ read: async () => 'ok' });
  let nextError;
  await handlers.read({}, {}, error => { nextError = error; });
  assert.equal(nextError, undefined);
  assert.equal(handlers.read.name, 'handleAsyncRoute');
});

test('all registered domain route endpoints finish with an async error boundary', () => {
  for (const router of [authRoutes, customerRoutes, trustRoutes, creditRoutes, legacyCreditRoutes, paymentRoutes, saleRoutes, dashboardRoutes, analyticsRoutes, reportRoutes]) {
    for (const layer of router.stack.filter(entry => entry.route)) {
      const handlers = layer.route.stack;
      assert.equal(handlers.at(-1).handle.name, 'handleAsyncRoute', `${layer.route.path} ${layer.route.methods}`);
    }
  }
});

test('module composition preserves the public and versioned API mount paths', () => {
  const uses = [];
  const app = { use: (path, router) => uses.push([path, router]) };
  mountPublicApiRoutes(app);
  mountAuthenticatedModuleRoutes(app);
  for (const version of ['/api', '/api/v1']) {
    assert.ok(uses.some(([path, router]) => path === `${version}/auth` && router === authRoutes));
    assert.ok(uses.some(([path, router]) => path === `${version}/customers` && router === customerRoutes));
    assert.ok(uses.some(([path, router]) => path === `${version}/credits` && router === creditRoutes));
    assert.ok(uses.some(([path, router]) => path === `${version}/payments` && router === paymentRoutes));
    assert.ok(uses.some(([path, router]) => path === `${version}/reports` && router === reportRoutes));
  }
});

test('domain public interfaces expose cross-module use cases without service-file imports', () => {
  assert.equal(typeof customers.assertCustomerOwnership, 'function');
  assert.equal(typeof credits.getCredit, 'function');
  assert.equal(typeof credits.issueCredit, 'function');
  assert.equal(typeof payments.recordPayment, 'function');
  assert.equal(typeof sales.recordCreditSaleInTransaction, 'function');
  assert.equal(typeof trustLevels.updateTrustLevel, 'function');
});
