'use strict';

/**
 * Integration tests for /api/auth routes
 *
 * Uses Jest mocks instead of mongodb-memory-server so no network access
 * or binary download is required.  All Mongoose model calls are stubbed,
 * allowing pure unit/integration testing of controllers, validators and
 * middleware without a real database.
 */

// ── Environment must be set BEFORE any app module is required ─────────────────
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET  = 'test_access_secret_super_secure_12345678';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_super_secure_12345678';
process.env.JWT_ACCESS_EXPIRES_IN  = '15m';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.CLIENT_URL  = 'http://localhost:5173';
process.env.EMAIL_HOST  = ''; // dev-mode: logs to console only

// ── Mock Mongoose so it never tries to connect ────────────────────────────────
jest.mock('mongoose', () => {
  const actual = jest.requireActual('mongoose');
  return {
    ...actual,
    connect: jest.fn().mockResolvedValue({}),
    disconnect: jest.fn().mockResolvedValue({}),
  };
});

const request = require('supertest');
const app     = require('../server');
const User    = require('../models/User');
const { generateAccessToken } = require('../utils/jwt');
const { generateSecureToken, hashToken } = require('../utils/crypto');

// ── Shared test data ──────────────────────────────────────────────────────────

const validUser = {
  name:            'Alice Smith',
  email:           'alice@example.com',
  phone:           '+1234567890',
  password:        'Password1!',
  confirmPassword: 'Password1!',
};

// ── Helper: build a minimal user document that mirrors what Mongoose returns ──

function buildUserDoc(overrides = {}) {
  const base = {
    _id:                   'user_id_123',
    name:                  validUser.name,
    email:                 validUser.email.toLowerCase(),
    phone:                 validUser.phone,
    role:                  'staff',
    isActive:              true,
    emailVerified:         false,
    refreshTokenHash:      null,
    passwordResetTokenHash: null,
    passwordResetExpires:  null,
    createdAt:             new Date(),
    updatedAt:             new Date(),
    ...overrides,
  };

  base.comparePassword = jest.fn().mockResolvedValue(true);
  base.toSafeObject = jest.fn().mockReturnValue({
    _id:          base._id,
    name:         base.name,
    email:        base.email,
    phone:        base.phone,
    role:         base.role,
    isActive:     base.isActive,
    emailVerified: base.emailVerified,
    createdAt:    base.createdAt,
    updatedAt:    base.updatedAt,
  });
  base.save = jest.fn().mockResolvedValue(base);
  return base;
}

// ── Re-usable helper: inject a valid access-token cookie ─────────────────────

function withAuth(req, userDoc) {
  const token = generateAccessToken({ userId: userDoc._id, role: userDoc.role });
  return req.set('Cookie', `accessToken=${token}`);
}

// ── Reset mocks between tests ─────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
});

// =============================================================================
// POST /api/auth/register
// =============================================================================

describe('POST /api/auth/register', () => {
  const adminDoc = () => buildUserDoc({ _id: 'admin_id_1', role: 'super_admin' });

  it('rejects unauthenticated registration with 401', async () => {
    const res = await request(app).post('/api/auth/register').send(validUser);
    expect(res.status).toBe(401);
  });

  it('registers a new user when called by an admin and returns 201 with safe user data', async () => {
    const doc = buildUserDoc();
    jest.spyOn(User, 'findById').mockResolvedValue(adminDoc());
    jest.spyOn(User, 'findOne').mockResolvedValue(null);     // email not taken
    jest.spyOn(User, 'create').mockResolvedValue(doc);

    const res = await withAuth(request(app).post('/api/auth/register'), adminDoc()).send(validUser);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toBeDefined();
    expect(res.body.data.user.email).toBe(validUser.email.toLowerCase());
    expect(res.body.data.user.role).toBe('staff');
    // Sensitive fields must NOT be present
    expect(res.body.data.user.password).toBeUndefined();
    expect(res.body.data.user.refreshTokenHash).toBeUndefined();
    // HttpOnly cookies should be set
    expect(res.headers['set-cookie']).toBeDefined();
  });

  it('returns 409 when email is already registered', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(adminDoc());
    jest.spyOn(User, 'findOne').mockResolvedValue(buildUserDoc()); // email exists

    const res = await withAuth(request(app).post('/api/auth/register'), adminDoc()).send(validUser);

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });

  it('returns 400 for a weak password (missing special character)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(adminDoc());
    const res = await withAuth(request(app).post('/api/auth/register'), adminDoc())
      .send({ ...validUser, password: 'Password1', confirmPassword: 'Password1' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.errors).toBeDefined();
  });

  it('returns 400 when required fields are missing', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(adminDoc());
    const res = await withAuth(request(app).post('/api/auth/register'), adminDoc())
      .send({ email: 'x@x.com' }); // name, phone, password missing

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('returns 400 when confirmPassword does not match', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(adminDoc());
    const res = await withAuth(request(app).post('/api/auth/register'), adminDoc())
      .send({ ...validUser, confirmPassword: 'DifferentPass1!' });

    expect(res.status).toBe(400);
    expect(res.body.errors.some((e) => e.field === 'confirmPassword')).toBe(true);
  });

  it('always assigns role=staff regardless of role field in body', async () => {
    const doc = buildUserDoc({ role: 'staff' });
    jest.spyOn(User, 'findById').mockResolvedValue(adminDoc());
    jest.spyOn(User, 'findOne').mockResolvedValue(null);
    jest.spyOn(User, 'create').mockResolvedValue(doc);

    const res = await withAuth(request(app).post('/api/auth/register'), adminDoc())
      .send({ ...validUser, role: 'super_admin' });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('staff');
    // Confirm create was called without a privileged role
    expect(User.create).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'staff' })
    );
  });
});

// =============================================================================
// POST /api/auth/login
// =============================================================================

describe('POST /api/auth/login', () => {

  it('returns 200 and sets cookies for valid credentials', async () => {
    const doc = buildUserDoc();
    doc.comparePassword = jest.fn().mockResolvedValue(true);

    jest.spyOn(User, 'findOne').mockReturnValue({
      select: jest.fn().mockResolvedValue(doc),
    });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: validUser.password });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe(validUser.email.toLowerCase());
    expect(res.headers['set-cookie']).toBeDefined();
  });

  it('returns 401 "Invalid credentials." for wrong password', async () => {
    const doc = buildUserDoc();
    doc.comparePassword = jest.fn().mockResolvedValue(false); // wrong password

    jest.spyOn(User, 'findOne').mockReturnValue({
      select: jest.fn().mockResolvedValue(doc),
    });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: 'WrongPass1!' });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid credentials.');
  });

  it('returns 401 "Invalid credentials." for non-existent email', async () => {
    jest.spyOn(User, 'findOne').mockReturnValue({
      select: jest.fn().mockResolvedValue(null), // user not found
    });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'Password1!' });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid credentials.');
  });

  it('returns 403 for a deactivated account', async () => {
    const doc = buildUserDoc({ isActive: false });
    doc.comparePassword = jest.fn().mockResolvedValue(true);

    jest.spyOn(User, 'findOne').mockReturnValue({
      select: jest.fn().mockResolvedValue(doc),
    });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: validUser.password });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('returns 400 for missing email', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ password: 'Password1!' });

    expect(res.status).toBe(400);
  });
});

// =============================================================================
// POST /api/auth/logout
// =============================================================================

describe('POST /api/auth/logout', () => {

  it('returns 200 and clears cookies when authenticated', async () => {
    const doc = buildUserDoc();

    // authenticate middleware: findById
    jest.spyOn(User, 'findById').mockResolvedValue(doc);

    const res = await withAuth(
      request(app).post('/api/auth/logout'),
      doc
    );

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('Logged out successfully.');

    // Cookies should be cleared (Max-Age=0 or Expires in epoch)
    const cookies = res.headers['set-cookie'] || [];
    const clearedAccessToken = cookies.some(
      (c) =>
        c.startsWith('accessToken=') &&
        (c.includes('Max-Age=0') ||
          c.includes('Expires=Thu, 01 Jan 1970') ||
          c.match(/accessToken=;/))
    );
    expect(clearedAccessToken).toBe(true);
  });

  it('returns 401 when no access token is provided', async () => {
    const res = await request(app).post('/api/auth/logout');

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });
});

// =============================================================================
// GET /api/auth/me
// =============================================================================

describe('GET /api/auth/me', () => {

  it('returns the authenticated user profile', async () => {
    const doc = buildUserDoc();
    jest.spyOn(User, 'findById').mockResolvedValue(doc);

    const res = await withAuth(request(app).get('/api/auth/me'), doc);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toBeDefined();
    expect(res.body.data.user.email).toBe(validUser.email.toLowerCase());
    // No sensitive fields
    expect(res.body.data.user.password).toBeUndefined();
  });

  it('returns 401 when no token is provided', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });
});

// =============================================================================
// POST /api/auth/forgot-password
// =============================================================================

describe('POST /api/auth/forgot-password', () => {

  it('returns 200 for a registered email (generic message)', async () => {
    const doc = buildUserDoc();
    jest.spyOn(User, 'findOne').mockResolvedValue(doc);

    const res = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: validUser.email });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toMatch(/reset link has been sent/i);
  });

  it('returns same 200 for an unregistered email (prevents user enumeration)', async () => {
    jest.spyOn(User, 'findOne').mockResolvedValue(null);

    const res = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'unknown@example.com' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toMatch(/reset link has been sent/i);
  });

  it('returns 400 when email field is missing', async () => {
    const res = await request(app)
      .post('/api/auth/forgot-password')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});

// =============================================================================
// POST /api/auth/reset-password
// =============================================================================

describe('POST /api/auth/reset-password', () => {

  it('returns 400 for an invalid/fake reset token', async () => {
    jest.spyOn(User, 'findOne').mockReturnValue({
      select: jest.fn().mockResolvedValue(null), // no matching user
    });

    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: 'fake-token-that-does-not-exist', newPassword: 'NewPass1!' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/invalid or expired/i);
  });

  it('returns 200 and resets password with a valid token', async () => {
    const rawToken  = generateSecureToken();
    const tokenHash = hashToken(rawToken);
    const doc       = buildUserDoc({
      passwordResetTokenHash: tokenHash,
      passwordResetExpires:   new Date(Date.now() + 60 * 60 * 1000),
    });

    jest.spyOn(User, 'findOne').mockReturnValue({
      select: jest.fn().mockResolvedValue(doc),
    });

    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: rawToken, newPassword: 'NewSecure1!' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    // Verify the doc's password field was updated and tokens cleared
    expect(doc.password).toBe('NewSecure1!');
    expect(doc.passwordResetTokenHash).toBeNull();
    expect(doc.refreshTokenHash).toBeNull();
    // Cookies cleared — Express clearCookie uses Expires=epoch or Max-Age=0
    const cookies = res.headers['set-cookie'] || [];
    const accessCleared = cookies.some(
      (c) =>
        c.startsWith('accessToken=') &&
        (c.includes('Max-Age=0') ||
          c.includes('Expires=Thu, 01 Jan 1970') ||
          c.match(/accessToken=;/))
    );
    expect(accessCleared).toBe(true);
  });

  it('returns 400 when newPassword fails strength validation', async () => {
    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: 'some-token', newPassword: 'weak' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});

// =============================================================================
// PATCH /api/auth/update-profile
// =============================================================================

describe('PATCH /api/auth/update-profile', () => {

  it('updates name and phone for authenticated user', async () => {
    const doc = buildUserDoc();
    jest.spyOn(User, 'findById').mockResolvedValue(doc);

    const res = await withAuth(
      request(app)
        .patch('/api/auth/update-profile')
        .send({ name: 'Alice Updated', phone: '+9876543210' }),
      doc
    );

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('returns 401 without authentication', async () => {
    const res = await request(app)
      .patch('/api/auth/update-profile')
      .send({ name: 'Hacker' });

    expect(res.status).toBe(401);
  });
});

// =============================================================================
// PATCH /api/auth/change-password
// =============================================================================

describe('PATCH /api/auth/change-password', () => {

  it('changes password successfully for authenticated user', async () => {
    const doc = buildUserDoc();
    doc.comparePassword = jest.fn().mockResolvedValue(true);

    // authenticate → findById (no select)
    // changePassword → findById with select
    jest.spyOn(User, 'findById')
      .mockResolvedValueOnce(doc)   // authenticate
      .mockReturnValueOnce({ select: jest.fn().mockResolvedValue(doc) }); // controller

    const res = await withAuth(
      request(app)
        .patch('/api/auth/change-password')
        .send({ currentPassword: 'Password1!', newPassword: 'NewPass2@' }),
      doc
    );

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('returns 401 for incorrect current password', async () => {
    const doc = buildUserDoc();
    doc.comparePassword = jest.fn().mockResolvedValue(false);

    jest.spyOn(User, 'findById')
      .mockResolvedValueOnce(doc) // authenticate
      .mockReturnValueOnce({ select: jest.fn().mockResolvedValue(doc) }); // controller

    const res = await withAuth(
      request(app)
        .patch('/api/auth/change-password')
        .send({ currentPassword: 'WrongPass1!', newPassword: 'NewPass2@' }),
      doc
    );

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Current password is incorrect.');
  });
});

// =============================================================================
// Health check
// =============================================================================

describe('GET /api/health', () => {
  it('returns 200 with server status', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toMatch(/server is running/i);
  });
});
