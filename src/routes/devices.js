import express from 'express';
import Joi from 'joi';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { getDb } from '../db.js';
import { authenticateJWT, requireRole } from '../auth.js';

const router = express.Router();

const deviceSchema = Joi.object({
  device_id: Joi.string().alphanum().min(6).max(64).required(),
  animal_id: Joi.number().integer().allow(null),
  firmware: Joi.string().allow('', null)
});

function generateApiKey() {
  return crypto.randomBytes(18).toString('base64url');
}

router.use(authenticateJWT);

router.get('/', (req, res) => {
  const db = getDb();
  const rows = db.prepare(`SELECT d.*, a.tag_id AS animal_tag FROM devices d LEFT JOIN animals a ON a.id = d.animal_id ORDER BY d.created_at DESC`).all();
  res.json(rows);
});

router.get('/:id', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM devices WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json(row);
});

router.post('/', requireRole('staff'), (req, res) => {
  const { error, value } = deviceSchema.validate(req.body);
  if (error) return res.status(400).json({ error: error.message });
  const db = getDb();
  const apiKey = generateApiKey();
  const api_key_hash = bcrypt.hashSync(apiKey, 10);
  try {
    const stmt = db.prepare(`INSERT INTO devices (device_id, animal_id, api_key_hash, firmware) VALUES (?,?,?,?)`);
    const info = stmt.run(value.device_id, value.animal_id || null, api_key_hash, value.firmware || null);
    const created = db.prepare('SELECT * FROM devices WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ device: created, apiKey });
  } catch (e) {
    if (String(e).includes('UNIQUE')) return res.status(409).json({ error: 'device_id already exists' });
    res.status(500).json({ error: 'Failed to create device' });
  }
});

router.post('/:id/rotate-key', requireRole('admin'), (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM devices WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  const apiKey = generateApiKey();
  const api_key_hash = bcrypt.hashSync(apiKey, 10);
  db.prepare('UPDATE devices SET api_key_hash=? WHERE id=?').run(api_key_hash, req.params.id);
  res.json({ success: true, apiKey });
});

router.put('/:id', requireRole('staff'), (req, res) => {
  const { error, value } = deviceSchema.fork(['device_id'], (s) => s.optional()).validate(req.body);
  if (error) return res.status(400).json({ error: error.message });
  const db = getDb();
  const existing = db.prepare('SELECT * FROM devices WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  const updated = { ...existing, ...value };
  try {
    db.prepare('UPDATE devices SET device_id=?, animal_id=?, firmware=? WHERE id=?').run(updated.device_id, updated.animal_id, updated.firmware, req.params.id);
    const row = db.prepare('SELECT * FROM devices WHERE id = ?').get(req.params.id);
    res.json(row);
  } catch (e) {
    if (String(e).includes('UNIQUE')) return res.status(409).json({ error: 'device_id already exists' });
    res.status(500).json({ error: 'Failed to update device' });
  }
});

router.delete('/:id', requireRole('admin'), (req, res) => {
  const db = getDb();
  const info = db.prepare('DELETE FROM devices WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Not found' });
  res.json({ success: true });
});

export default router;