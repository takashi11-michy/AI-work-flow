import express from 'express';
import Joi from 'joi';
import { getDb } from '../db.js';
import { authenticateJWT, requireRole } from '../auth.js';

const router = express.Router();

router.use(authenticateJWT);

router.get('/', (req, res) => {
  const { error, value } = Joi.object({
    unresolved: Joi.boolean().default(false),
    limit: Joi.number().integer().min(1).max(500).default(100)
  }).validate(req.query);
  if (error) return res.status(400).json({ error: error.message });
  const db = getDb();
  const where = value.unresolved ? 'WHERE resolved_at IS NULL' : '';
  const rows = db.prepare(`SELECT * FROM alerts ${where} ORDER BY created_at DESC LIMIT ?`).all(value.limit);
  res.json(rows);
});

router.post('/:id/resolve', requireRole('staff'), (req, res) => {
  const db = getDb();
  const info = db.prepare('UPDATE alerts SET resolved_at = CURRENT_TIMESTAMP WHERE id = ? AND resolved_at IS NULL').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Not found or already resolved' });
  res.json({ success: true });
});

export default router;