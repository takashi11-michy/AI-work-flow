import express from 'express';
import Joi from 'joi';
import { getDb } from '../db.js';
import { authenticateJWT, hashPassword, signJwt, verifyPassword, firstUserExists, requireRole } from '../auth.js';

const router = express.Router();

const registerSchema = Joi.object({
  name: Joi.string().min(2).max(100).required(),
  email: Joi.string().email().required(),
  password: Joi.string().min(6).max(128).required(),
  role: Joi.string().valid('admin','staff','viewer').default('staff')
});

router.post('/register', authenticateIfNotExists, (req, res) => {
  const { error, value } = registerSchema.validate(req.body);
  if (error) return res.status(400).json({ error: error.message });
  const db = getDb();
  const { name, email, password, role } = value;
  try {
    const password_hash = hashPassword(password);
    const stmt = db.prepare('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)');
    const info = stmt.run(name, email.toLowerCase(), password_hash, role);
    return res.status(201).json({ id: info.lastInsertRowid, name, email, role });
  } catch (e) {
    if (String(e).includes('UNIQUE')) return res.status(409).json({ error: 'Email already exists' });
    return res.status(500).json({ error: 'Failed to register' });
  }
});

function authenticateIfNotExists(req, res, next) {
  if (!firstUserExists()) {
    return next();
  }
  return authenticateJWT(req, res, () => requireRole('admin')(req, res, next));
}

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required()
});

router.post('/login', (req, res) => {
  const { error, value } = loginSchema.validate(req.body);
  if (error) return res.status(400).json({ error: error.message });
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(value.email.toLowerCase());
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });
  const ok = verifyPassword(value.password, user.password_hash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
  const token = signJwt({ id: user.id, email: user.email, role: user.role, name: user.name });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

router.get('/me', authenticateJWT, (req, res) => {
  res.json({ user: req.user });
});

export default router;