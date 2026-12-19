import assert from 'node:assert/strict';
import test from 'node:test';
import { Request, Response } from 'express';
import { z } from 'zod';
import { AppError, errorHandler } from './errorHandler';

function createMockRes() {
  let statusCode = 200;
  let body: unknown;
  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    },
  } as unknown as Response;
  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body as Record<string, unknown>,
  };
}

const dummyReq = {} as Request;
const dummyNext = () => {};

test('errorHandler handles AppError with statusCode and code', () => {
  const mock = createMockRes();
  errorHandler(new AppError('Invalid scanId', 400, 'INVALID_OBJECT_ID'), dummyReq, mock.res, dummyNext);
  assert.equal(mock.getStatus(), 400);
  assert.deepEqual(mock.getBody(), { error: 'Invalid scanId', code: 'INVALID_OBJECT_ID' });
});

test('errorHandler maps ZodError to 400 with details', () => {
  const mock = createMockRes();
  let zodErr: unknown;
  try {
    z.object({ email: z.string().email() }).parse({ email: 'not-an-email' });
  } catch (err) {
    zodErr = err;
  }
  errorHandler(zodErr, dummyReq, mock.res, dummyNext);
  assert.equal(mock.getStatus(), 400);
  const body = mock.getBody();
  assert.equal(body.error, 'Validation failed');
  assert.ok(Array.isArray(body.details) && body.details.length === 1);
});

test('errorHandler maps Mongoose CastError to 400', () => {
  const mock = createMockRes();
  const err = Object.assign(new Error('Cast to ObjectId failed'), { name: 'CastError' });
  errorHandler(err, dummyReq, mock.res, dummyNext);
  assert.equal(mock.getStatus(), 400);
  assert.deepEqual(mock.getBody(), { error: 'Invalid identifier' });
});

test('errorHandler maps Mongo duplicate key error (11000) to 409', () => {
  const mock = createMockRes();
  const err = Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
  errorHandler(err, dummyReq, mock.res, dummyNext);
  assert.equal(mock.getStatus(), 409);
  assert.deepEqual(mock.getBody(), { error: 'Resource already exists' });
});

test('errorHandler hides internal error message and stack in production', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  const origConsoleError = console.error;
  console.error = () => {};
  try {
    const mock = createMockRes();
    errorHandler(new Error('sensitive db connection detail'), dummyReq, mock.res, dummyNext);
    assert.equal(mock.getStatus(), 500);
    assert.deepEqual(mock.getBody(), { error: 'Internal server error' });
    assert.equal('stack' in mock.getBody(), false);
  } finally {
    console.error = origConsoleError;
    if (prevNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = prevNodeEnv;
    }
  }
});

