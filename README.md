# AccuBooks – Accounting Management Software

A professional, production-grade MERN Stack Accounting Management Software.  
**Current Stage:** Authentication Module (Stage 1 of development)

---

## Table of Contents

- [Overview](#overview)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Features](#features)
- [User Roles & Permissions](#user-roles--permissions)
- [API Endpoints](#api-endpoints)
- [Environment Setup](#environment-setup)
- [Installation & Running](#installation--running)
- [Testing](#testing)
- [Integration Guide for Team Members](#integration-guide-for-team-members)
- [Security Architecture](#security-architecture)

---

## Overview

AccuBooks is a full-stack accounting management software built on the MERN stack. This repository contains the complete **Authentication Module**, designed to be extended by other team members with accounting, invoicing, reporting, and other business modules.

---

## Technology Stack

| Layer        | Technology                                      |
|--------------|-------------------------------------------------|
| Frontend     | React 18, Vite, Tailwind CSS, React Router v6  |
| Backend      | Node.js, Express.js                             |
| Database     | MongoDB Atlas (via Mongoose)                    |
| Auth         | JWT (access + refresh tokens), bcryptjs         |
| Security     | HttpOnly cookies, Helmet, CORS, Rate limiting   |
| Email        | Nodemailer (SMTP)                               |
| Testing      | Jest, Supertest                                 |

---

## Project Structure

```
accounting-software/
├── client/                          # React frontend (Vite)
│   ├── src/
│   │   ├── assets/                  # Static assets
│   │   ├── components/
│   │   │   └── common/              # Reusable UI components
│   │   │       ├── Alert.jsx
│   │   │       ├── FormField.jsx
│   │   │       ├── LoadingSpinner.jsx
│   │   │       ├── PasswordInput.jsx
│   │   │       └── RoleBadge.jsx
│   │   ├── context/
│   │   │   └── AuthContext.jsx      # Global auth state
│   │   ├── hooks/
│   │   │   └── useAuth.js           # Auth hook
│   │   ├── layouts/
│   │   │   ├── AuthLayout.jsx       # Layout for auth pages
│   │   │   └── DashboardLayout.jsx  # Layout for protected pages
│   │   ├── pages/
│   │   │   ├── LoginPage.jsx
│   │   │   ├── RegisterPage.jsx
│   │   │   ├── ForgotPasswordPage.jsx
│   │   │   ├── ResetPasswordPage.jsx
│   │   │   ├── DashboardPage.jsx
│   │   │   ├── ProfilePage.jsx
│   │   │   ├── LoadingPage.jsx
│   │   │   └── UnauthorizedPage.jsx
│   │   ├── routes/
│   │   │   ├── ProtectedRoute.jsx   # Auth guard
│   │   │   └── PublicRoute.jsx      # Redirect if logged in
│   │   ├── services/
│   │   │   ├── api.js               # Axios instance + interceptors
│   │   │   └── authService.js       # Auth API calls
│   │   ├── utils/
│   │   │   ├── helpers.js
│   │   │   └── validators.js
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   └── package.json
│
├── server/                          # Express backend
│   ├── config/
│   │   ├── db.js                    # MongoDB connection
│   │   └── constants.js             # Roles, permissions, config
│   ├── controllers/
│   │   ├── authController.js        # Auth business logic
│   │   └── userController.js        # User management logic
│   ├── middleware/
│   │   ├── auth.js                  # authenticate, authenticateRefreshToken
│   │   ├── authorize.js             # Role authorization
│   │   ├── errorHandler.js          # Global error handler
│   │   └── rateLimiter.js           # Rate limiting
│   ├── models/
│   │   └── User.js                  # Mongoose User schema
│   ├── routes/
│   │   ├── authRoutes.js
│   │   └── userRoutes.js
│   ├── services/
│   │   └── tokenService.js          # Cookie management
│   ├── tests/
│   │   └── auth.test.js             # Jest + Supertest tests
│   ├── utils/
│   │   ├── crypto.js                # Token generation & hashing
│   │   ├── email.js                 # Nodemailer email service
│   │   ├── jwt.js                   # JWT helpers
│   │   └── response.js              # Standardized responses
│   ├── validators/
│   │   └── authValidators.js        # express-validator chains
│   ├── server.js                    # Entry point
│   ├── .env.example
│   └── package.json
│
├── .gitignore
└── README.md
```

---

## Features

### Authentication
- ✅ User Registration (name, email, phone, password)
- ✅ Email uniqueness validation
- ✅ Strong password validation (uppercase, lowercase, number, special char)
- ✅ bcryptjs password hashing (12 salt rounds)
- ✅ JWT-based login with access + refresh tokens
- ✅ Secure HttpOnly cookie authentication
- ✅ Refresh token rotation and revocation
- ✅ Refresh token hashed before DB storage
- ✅ Forgot Password (token emailed, dev mode logs to console)
- ✅ Secure password reset (token hashed in DB, 1 hour expiry)
- ✅ Logout (clears cookies + DB refresh token)
- ✅ User profile view and update
- ✅ Change password

### Security
- ✅ Rate limiting (login: 5/15min, register: 10/hr, forgot-password: 3/hr)
- ✅ Input validation (express-validator)
- ✅ Helmet HTTP security headers
- ✅ CORS restricted to CLIENT_URL
- ✅ No sensitive data in API responses
- ✅ Same error message whether email exists or not (forgot password)

### Role-Based Access Control
- ✅ 4 roles: super_admin, admin, accountant, staff
- ✅ Public registration always assigns "staff"
- ✅ Only admins can change roles/status
- ✅ Backend middleware enforces role permissions
- ✅ Frontend shows/hides UI based on role

---

## User Roles & Permissions

| Role        | Register Users | Manage Roles | Manage Status | View All Users |
|-------------|:--------------:|:------------:|:-------------:|:--------------:|
| super_admin | ✅             | ✅ (any role)| ✅            | ✅             |
| admin       | ✅             | ✅ (accountant/staff only) | ✅ | ✅        |
| accountant  | ❌             | ❌           | ❌            | ❌             |
| staff       | ❌             | ❌           | ❌            | ❌             |

---

## API Endpoints

### Auth Routes (`/api/auth`)

| Method | Endpoint               | Auth Required | Description                        |
|--------|------------------------|:-------------:|------------------------------------|
| POST   | /register              | No            | Register new user (always staff)   |
| POST   | /login                 | No            | Login with email & password        |
| POST   | /logout                | Yes           | Logout & invalidate refresh token  |
| POST   | /refresh               | No*           | Refresh access token (cookie)      |
| GET    | /me                    | Yes           | Get current authenticated user     |
| POST   | /forgot-password       | No            | Request password reset email       |
| POST   | /reset-password        | No            | Reset password with token          |
| PATCH  | /update-profile        | Yes           | Update name and phone              |
| PATCH  | /change-password       | Yes           | Change password (requires current) |

### User Routes (`/api/users`) — Admin only

| Method | Endpoint               | Required Role      | Description              |
|--------|------------------------|--------------------|--------------------------|
| GET    | /                      | admin/super_admin  | Get all users (paginated)|
| GET    | /:id                   | admin/super_admin  | Get user by ID           |
| PATCH  | /:id/role              | admin/super_admin  | Update user role         |
| PATCH  | /:id/status            | admin/super_admin  | Activate/deactivate user |

### Standard API Response Format

```json
// Success
{
  "success": true,
  "message": "Operation description",
  "data": { ... },
  "timestamp": "2024-01-01T00:00:00.000Z"
}

// Error
{
  "success": false,
  "message": "Error description",
  "errors": [ ... ],
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

---

## Environment Setup

### Backend (`server/.env`)

Copy `server/.env.example` to `server/.env` and fill in your values:

```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb+srv://<user>:<password>@cluster.mongodb.net/accubooks?retryWrites=true&w=majority
JWT_ACCESS_SECRET=your-super-secret-access-key-min-32-chars
JWT_REFRESH_SECRET=your-super-secret-refresh-key-min-32-chars
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your-email@gmail.com
EMAIL_PASSWORD=your-app-password
EMAIL_FROM="AccuBooks <noreply@accubooks.com>"
```

**MongoDB Atlas Setup:**
1. Create account at [MongoDB Atlas](https://www.mongodb.com/atlas)
2. Create a new cluster (free M0 tier is fine)
3. Create database user with read/write permissions
4. Add your IP to Network Access
5. Copy the connection string into `MONGO_URI`

**Gmail SMTP Setup (for email):**
1. Enable 2-Factor Authentication on Gmail
2. Generate an App Password (Google Account → Security → App Passwords)
3. Use the app password as `EMAIL_PASSWORD`

> **Development Note:** If `EMAIL_HOST` is not set, the backend will log password reset URLs to the server console instead of sending emails. This is safe for local development.

### Frontend (`client/.env.local`)

```env
VITE_API_URL=http://localhost:5000/api
```

---

## Installation & Running

### Prerequisites
- Node.js 18+ 
- npm 9+
- MongoDB Atlas account (or local MongoDB)

### 1. Clone & Install

```bash
# Clone the repository
git clone <your-repo-url>
cd accounting-software

# Install backend dependencies
cd server
npm install

# Install frontend dependencies
cd ../client
npm install
```

### 2. Configure Environment

```bash
# Backend
cd server
copy .env.example .env
# Edit .env with your values

# Frontend
cd ../client
copy .env.example .env.local
# Edit .env.local if needed
```

### 3. Run the Application

**Terminal 1 — Backend:**
```bash
cd server
npm run dev
# Server runs on http://localhost:5000
```

**Terminal 2 — Frontend:**
```bash
cd client
npm run dev
# Frontend runs on http://localhost:5173
```

### 4. Access the Application

Open your browser at: **http://localhost:5173**

---

## Testing

### Run Backend Tests

```bash
cd server
npm test
```

The test suite covers:
- User registration (success, duplicate email, weak password, missing fields)
- Login (valid credentials, invalid credentials)
- JWT token verification
- Protected route access
- Forgot/reset password flow
- Logout

### Manual Testing Checklist

```
[ ] Register a new user
[ ] Try registering with the same email (should fail)
[ ] Try weak password (should fail)
[ ] Login with correct credentials
[ ] Login with wrong password (same error message)
[ ] Access /dashboard (should work when logged in)
[ ] Access /dashboard in incognito (should redirect to /login)
[ ] Request forgot password
[ ] Check server console for reset URL (dev mode)
[ ] Reset password with token
[ ] Logout
[ ] Verify cookies are cleared after logout
[ ] Update profile
[ ] Change password
```

---

## Integration Guide for Team Members

This authentication module is designed to be extended by other team members.

### How to Access Authenticated User in a New Route

```javascript
// server/routes/invoiceRoutes.js (example)
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');

router.get('/invoices', authenticate, authorize('super_admin', 'admin', 'accountant'), getInvoices);
```

### The `req.user` Object (after `authenticate` middleware)

```json
{
  "_id": "...",
  "name": "John Doe",
  "email": "john@example.com",
  "phone": "+1234567890",
  "role": "accountant",
  "isActive": true,
  "emailVerified": false,
  "createdAt": "...",
  "updatedAt": "..."
}
```

### Role Constants

```javascript
const { ROLES } = require('./config/constants');
// ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT, ROLES.STAFF
```

### Standard Response Format

Always use the response utilities:
```javascript
const { successResponse, errorResponse } = require('./utils/response');

// Success
successResponse(res, 200, 'Invoice created', { invoice });

// Error
errorResponse(res, 400, 'Validation failed', errors);
```

### Adding New Protected Frontend Routes

```jsx
// In App.jsx, add:
<Route path="/invoices" element={
  <ProtectedRoute roles={['super_admin', 'admin', 'accountant']}>
    <InvoicesPage />
  </ProtectedRoute>
} />
```

### Accessing User in Frontend Components

```jsx
import { useAuth } from '../context/AuthContext';

function MyComponent() {
  const { user, isAuthenticated, isLoading } = useAuth();
  // user.name, user.email, user.role, user.isActive
}
```

---

## Security Architecture

| Feature                        | Implementation                            |
|--------------------------------|-------------------------------------------|
| Password storage               | bcryptjs hash (12 rounds)                 |
| Access token                   | JWT, 15 min expiry, HttpOnly cookie       |
| Refresh token                  | JWT, 7 day expiry, HttpOnly cookie, hashed in DB |
| Password reset token           | crypto.randomBytes(32), SHA-256 hashed in DB, 1hr expiry |
| Rate limiting                  | express-rate-limit per endpoint           |
| HTTP headers                   | Helmet middleware                         |
| CORS                           | Restricted to CLIENT_URL                  |
| Input validation               | express-validator on all inputs           |
| Role enforcement               | Backend middleware on every protected route |
| Sensitive data exposure        | select:false on password/token fields     |

---

## Development Notes

- Access tokens expire in **15 minutes**. The frontend auto-refreshes them using the refresh token cookie.
- Refresh tokens are **rotated** on every refresh (old token invalidated).
- Logout invalidates the refresh token in the database.
- The forgot-password endpoint always returns the same response regardless of whether the email exists (prevents email enumeration).
- In development, if `EMAIL_HOST` is not configured, reset URLs are logged to the **server console**.

---

*Built with ❤️ using MERN Stack — Authentication Module v1.0*

#   A c c o u n t i n g - s o f t w a r e  
 