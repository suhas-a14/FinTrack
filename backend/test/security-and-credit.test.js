import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import express from 'express';
import { once } from 'node:events';
import { resolveDueDate, issueCredit } from '../src/modules/credit-management/credit.service.js';
import User from '../src/modules/auth/auth.model.js';
import Customer from '../src/modules/customers/customer.model.js';
import CreditTransaction from '../src/modules/credit-management/creditTransaction.model.js';
import Payment from '../src/modules/payments/payment.model.js';
import Sale from '../src/modules/sales/sale.model.js';
import { authenticate } from '../src/shared/middleware/authenticate.js';
import { validateEnvironment, validateMongoUri } from '../src/config/environment.js';
import { authRateLimit } from '../src/shared/middleware/authRateLimit.js';
import { validationResult } from 'express-validator';
import { registerRules, loginRules } from '../src/modules/auth/auth.validation.js';
import { legacyCreateRules } from '../src/modules/credit-management/legacy.validation.js';
import { recordPayment } from '../src/modules/payments/payment.service.js';
import { paginationRules } from '../src/shared/middleware/paginationValidation.js';
import { pagination, paginationMeta } from '../src/shared/utils/responseHandler.js';
import { requireTrustedOrigin } from '../src/shared/middleware/requireTrustedOrigin.js';
import * as authController from '../src/modules/auth/auth.controller.js';

const { validateJwtSecret } = await import('../src/config/environment.js');

const require = createRequire(import.meta.url);
const replicaSetAvailable = (() => {
  try { require('mongodb-memory-server'); return true; } catch { return false; }
})();

test('JWT configuration rejects missing, empty, placeholders, and short values', () => {
  for (const secret of [undefined, '', '  ', 'development-secret-change-me', 'secret', 'your-secret-key', 'x'.repeat(31), 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa']) {
    assert.throws(() => validateJwtSecret(secret));
  }
  assert.equal(validateJwtSecret('d6e6c2cfe72243689f64a7e235ac9c3a974b09'), 'd6e6c2cfe72243689f64a7e235ac9c3a974b09');
});

test('startup configuration accepts only explicit supported values and a valid MongoDB URI', () => {
  const valid = { NODE_ENV: 'development', JWT_SECRET: process.env.JWT_SECRET, MONGODB_URI: 'mongodb://localhost:27017/smartledger', CLIENT_URL: 'http://localhost:5173' };
  assert.equal(validateEnvironment(valid).nodeEnv, 'development');
  assert.throws(() => validateEnvironment({ ...valid, NODE_ENV: 'staging' }), /NODE_ENV/);
  assert.throws(() => validateEnvironment({ ...valid, MONGODB_URI: '' }), /MONGODB_URI/);
  assert.throws(() => validateEnvironment({ ...valid, MONGODB_URI: 'http://localhost/smartledger' }), /MONGODB_URI/);
  assert.throws(() => validateMongoUri('mongodb://user:pass@'), /MONGODB_URI/);
  assert.throws(() => validateEnvironment({ ...valid, NODE_ENV: 'production', CLIENT_URL: undefined }), /CLIENT_URL/);
  assert.throws(() => validateEnvironment({ ...valid, NODE_ENV: 'production', CLIENT_URL: 'http://ledger.example.com' }), /CLIENT_URL/);
  const production = { ...valid, NODE_ENV: 'production', CLIENT_URL: 'https://ledger.example.com' };
  assert.equal(validateEnvironment(production).cookieSecure, true);
  assert.throws(() => validateEnvironment({ ...production, JWT_EXPIRES_IN: '90d' }), /JWT_EXPIRES_IN/);
  assert.throws(() => validateEnvironment({ ...production, AUTH_COOKIE_SAME_SITE: 'none' }), /AUTH_COOKIE_SECURE/);
  assert.equal(validateEnvironment({ ...production, AUTH_COOKIE_SAME_SITE: 'none', AUTH_COOKIE_SECURE: 'true' }).cookieSameSite, 'none');
});

test('auth validation bounds fields and rejects malformed registration/login inputs', async () => {
  const validate = async (rules, body) => {
    const req = { body, params: {}, query: {} };
    for (const rule of rules) await rule.run(req);
    return validationResult(req).array();
  };
  const good = { name: 'Asha Rao', businessName: 'Asha Stores', email: 'asha@example.com', password: 'long-enough-test-passphrase', phone: '' };
  assert.equal((await validate(registerRules, good)).length, 0);
  assert.ok((await validate(registerRules, { ...good, email: 'x'.repeat(255) })).length);
  assert.ok((await validate(registerRules, { ...good, name: 'x'.repeat(121) })).length);
  assert.ok((await validate(registerRules, { ...good, businessName: 'x'.repeat(161) })).length);
  assert.ok((await validate(registerRules, { ...good, email: 'not-an-email' })).length);
  assert.ok((await validate(registerRules, { ...good, password: '' })).length);
  assert.ok((await validate(registerRules, { ...good, password: 'short' })).length);
  assert.ok((await validate(registerRules, { ...good, password: '🔐'.repeat(20) })).length);
  assert.ok((await validate(loginRules, { email: {}, password: 'x' })).length);
  assert.ok((await validate(loginRules, { email: 'a@example.com', password: 'x'.repeat(129) })).length);
});

test('legacy repayment validation supports matching ID aliases and rejects malformed or conflicting IDs', async () => {
  const validate = async (body, headers = { 'idempotency-key': 'payment-request-123' }) => {
    const req = { body, params: {}, query: {}, headers };
    for (const rule of legacyCreateRules) await rule.run(req);
    return validationResult(req).array();
  };
  const id = '507f1f77bcf86cd799439011';
  const base = { type: 'repayment', customerId: id, amount: '1250', paymentMethod: 'upi' };
  assert.equal((await validate({ ...base, creditTransactionId: id, transactionId: id })).length, 0);
  assert.equal((await validate({ ...base, transactionId: id })).length, 0);
  assert.ok((await validate({ ...base })).length);
  assert.ok((await validate({ ...base, creditTransactionId: 'bad' })).length);
  assert.ok((await validate({ ...base, creditTransactionId: id, transactionId: '507f1f77bcf86cd799439012' })).length);
  assert.ok((await validate({ ...base, paymentMethod: 'Crypto' })).length);
  assert.ok((await validate({ ...base, customerId: {} })).length);
  assert.ok((await validate({ ...base, amount: '1.25', creditTransactionId: id })).length);
  assert.ok((await validate({ ...base, amount: '-2', creditTransactionId: id })).length);
  assert.ok((await validate({ ...base, creditTransactionId: id }, {})).length);
});

test('payment service rejects malformed identifiers, amounts, methods, and idempotency keys before database access', async () => {
  const validIds = { customerId: '507f1f77bcf86cd799439011', creditTransactionId: '507f1f77bcf86cd799439012' };
  for (const input of [
    { ...validIds, customerId: 'bad', amount: 1 },
    { ...validIds, amount: 0 },
    { ...validIds, amount: -1 },
    { ...validIds, amount: 1.234 },
    { ...validIds, amount: 1, paymentMethod: 'Bitcoin' },
    { ...validIds, amount: 1, idempotencyKey: 'bad' }
  ]) await assert.rejects(recordPayment('507f1f77bcf86cd799439013', input), { status: 400 });
});

test('pagination validation rejects invalid values and caps page size with stable metadata', async () => {
  const validate = async query => {
    const req = { body: {}, params: {}, query };
    for (const rule of paginationRules) await rule.run(req);
    return validationResult(req).array();
  };
  assert.equal((await validate({ page: '1', limit: '20' })).length, 0);
  assert.ok((await validate({ page: '0', limit: '20' })).length);
  assert.ok((await validate({ page: '-1', limit: '20' })).length);
  assert.ok((await validate({ page: '1.5', limit: '20' })).length);
  assert.ok((await validate({ page: '1', limit: '0' })).length);
  assert.equal(pagination({ page: '2', limit: '1000' }).limit, 100);
  assert.deepEqual(paginationMeta(2, 20, 41), { currentPage: 2, pageSize: 20, totalRecords: 41, totalPages: 3, hasNextPage: true, hasPreviousPage: true });
});

test('login and registration limits return the API 429 response and login recovers after expiry', async () => {
  const app = express(); app.set('trust proxy', false); app.use(express.json());
  app.post('/login', authRateLimit({ limit: 5, identifier: 2, windowMs: 100 }), (_req, res) => res.status(401).json({ success: false, message: 'Email or password is incorrect' }));
  app.post('/register', authRateLimit({ limit: 2, windowMs: 60_000 }), (_req, res) => res.status(201).json({ success: true }));
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const endpoint = `http://127.0.0.1:${server.address().port}`;
  const login = email => fetch(`${endpoint}/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'wrong' }) });
  try {
    assert.equal((await login('User@Example.com')).status, 401);
    assert.equal((await login('user@example.com')).status, 401);
    const limited = await login('USER@example.com');
    assert.equal(limited.status, 429);
    assert.equal((await limited.json()).success, false);
    assert.ok(limited.headers.get('ratelimit'));
    const registration = () => fetch(`${endpoint}/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal((await registration()).status, 201);
    assert.equal((await registration()).status, 201);
    assert.equal((await registration()).status, 429);
    await new Promise(resolve => setTimeout(resolve, 120));
    assert.equal((await login('user@example.com')).status, 401);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('JWT tokens verify only with the configured secret', () => {
  const secret = 'd6e6c2cfe72243689f64a7e235ac9c3a974b09';
  const token = jwt.sign({ id: 'user-id' }, validateJwtSecret(secret));
  assert.equal(jwt.verify(token, secret).id, 'user-id');
  assert.throws(() => jwt.verify(token, 'another-strong-secret-that-is-long-enough'));
});

test('authentication middleware accepts configured tokens and rejects tokens signed with another secret', () => {
  const invoke = token => {
    const req = { headers: { authorization: `Bearer ${token}` } };
    let nextCalled = false;
    const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
    authenticate(req, res, () => { nextCalled = true; });
    return { req, res, nextCalled };
  };
  const secret = process.env.JWT_SECRET;
  const valid = invoke(jwt.sign({ id: 'middleware-user' }, secret));
  assert.equal(valid.nextCalled, true);
  assert.equal(valid.req.user.id, 'middleware-user');
  const forged = invoke(jwt.sign({ id: 'attacker' }, 'another-strong-secret-that-is-long-enough'));
  assert.equal(forged.nextCalled, false);
  assert.equal(forged.res.statusCode, 401);
});

test('browser auth sets an HttpOnly cookie and origin checks reject cross-site writes', async () => {
  const originalCreate = User.create;
  User.create = async () => ({ id: '507f1f77bcf86cd799439011', name: 'Cookie User', businessName: 'Cookie Shop', email: 'cookie@example.invalid', phone: '' });
  const cookies = [];
  const res = { cookie(name, value, options) { cookies.push({ name, value, options }); }, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  try {
    await authController.register({ body: { name: 'Cookie User', businessName: 'Cookie Shop', email: 'cookie@example.invalid', password: 'not-a-real-password' } }, res);
    assert.equal(cookies[0].name, 'smartledger-auth');
    assert.equal(cookies[0].options.httpOnly, true);
    assert.equal(cookies[0].options.sameSite, 'lax');
    assert.equal(Object.hasOwn(res.body.data, 'token'), false);
  } finally { User.create = originalCreate; }
  const invoke = (origin, cookie) => {
    const req = { method: 'POST', headers: { cookie }, get: () => origin };
    const result = { next: false, status: 200, setStatus(code) { this.status = code; }, json(body) { this.body = body; } };
    requireTrustedOrigin(req, { status(code) { result.setStatus(code); return this; }, json(body) { result.json(body); return this; } }, () => { result.next = true; });
    return result;
  };
  assert.equal(invoke('http://localhost:5173', 'smartledger-auth=abc').next, true);
  assert.equal(invoke('https://attacker.example', 'smartledger-auth=abc').status, 403);
  assert.equal(invoke(undefined, 'smartledger-auth=abc').status, 403);
});

test('auth registration generates a token signed with the validated JWT configuration', async () => {
  const { register } = await import('../src/modules/auth/auth.service.js');
  const originalCreate = User.create;
  User.create = async () => ({ id: '507f1f77bcf86cd799439011', name: 'Test User', businessName: 'Test Shop', email: 'token@example.invalid', phone: '' });
  try {
    const result = await register({ name: 'Test User', businessName: 'Test Shop', email: 'token@example.invalid', password: 'not-a-real-password' });
    const claims = jwt.verify(result.token, process.env.JWT_SECRET);
    assert.equal(claims.id, '507f1f77bcf86cd799439011');
    assert.equal(claims.email, 'token@example.invalid');
    assert.throws(() => jwt.verify(result.token, 'another-strong-secret-that-is-long-enough'));
  } finally {
    User.create = originalCreate;
  }
});

test('backend startup refuses missing and insecure JWT configuration', () => {
  const entry = "import('./backend/src/config/environment.js').catch(() => process.exit(1))";
  for (const secret of ['', 'development-secret-change-me']) {
    const env = { ...process.env, NODE_ENV: 'test' };
    env.JWT_SECRET = secret;
    const run = spawnSync(process.execPath, ['--input-type=module', '-e', entry], { cwd: process.cwd(), env, encoding: 'utf8' });
    assert.notEqual(run.status, 0);
    assert.doesNotMatch(run.stderr, /development-secret-change-me/);
  }
});

test('explicit due dates accept today/future and reject malformed, impossible, empty, or past dates', () => {
  const now = new Date();
  const today = `${now.getUTCFullYear()}-${String(now.getUTCMonth()+1).padStart(2,'0')}-${String(now.getUTCDate()).padStart(2,'0')}`;
  assert.equal(resolveDueDate(today, 30).toISOString().slice(0,10), today);
  assert.throws(() => resolveDueDate('', 30), { status: 400 });
  assert.throws(() => resolveDueDate('2025-02-30', 30), { status: 400 });
  assert.throws(() => resolveDueDate('2020-01-01', 30), { status: 400 });
  assert.throws(() => resolveDueDate('12/31/2030', 30), { status: 400 });
  assert.ok(resolveDueDate('2099-12-31', 30) instanceof Date);
});

let memoryServer;
let canRunTransactions = false;
before(async () => {
  if (!replicaSetAvailable) return;
  const { MongoMemoryReplSet } = require('mongodb-memory-server');
  try {
    memoryServer = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(memoryServer.getUri(), { dbName: 'smartledger_test' });
    canRunTransactions = true;
  } catch {
    canRunTransactions = false;
  }
});
after(async () => {
  if (mongoose.connection.readyState) await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
});

test('credit issuance enforces outstanding limit under concurrent requests and rolls back violations', { skip: !replicaSetAvailable }, async t => {
  if (!canRunTransactions) return t.skip('Isolated MongoDB replica set could not start');
  await Promise.all([User.deleteMany({}), Customer.deleteMany({}), CreditTransaction.deleteMany({}), Payment.deleteMany({}), Sale.deleteMany({})]);
  const user = await User.create({ name: 'Test User', businessName: 'Test Shop', email: 'isolated-test@example.invalid', password: 'not-a-real-password', phone: '' });
  const customer = await Customer.create({ userId: user._id, name: 'Limit Customer', trustLevel: 'Bronze', creditLimitOverride: 10000 });
  await CreditTransaction.create({ userId: user._id, customerId: customer._id, creditAmount: 6000, amountPaid: 0, remainingBalance: 6000, dueDate: new Date(Date.now() + 86400000), trustLevelAtIssuance: 'Bronze' });
  const result = await Promise.allSettled(Array.from({ length: 8 }, () => issueCredit(String(user._id), { customerId: String(customer._id), amount: 3000 })));
  assert.equal(result.filter(x => x.status === 'fulfilled').length, 1);
  assert.ok(result.filter(x => x.status === 'rejected').every(x => x.reason.status === 409));
  const rows = await CreditTransaction.find({ userId: user._id, customerId: customer._id });
  assert.equal(rows.length, 2);
  assert.equal(rows.reduce((sum, row) => sum + row.remainingBalance, 0), 9000);
  assert.equal(await Sale.countDocuments({ userId: user._id, customerId: customer._id }), 1);
});
