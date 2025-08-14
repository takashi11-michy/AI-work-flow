import express from 'express';
import Joi from 'joi';
import bcrypt from 'bcryptjs';
import { getDb } from '../db.js';
import { authenticateJWT, requireRole } from '../auth.js';

const router = express.Router();

const querySchema = Joi.object({
  animal_id: Joi.number().integer(),
  device_id: Joi.number().integer(),
  limit: Joi.number().integer().min(1).max(500).default(100)
});

router.get('/', authenticateJWT, (req, res) => {
  const { error, value } = querySchema.validate(req.query);
  if (error) return res.status(400).json({ error: error.message });
  const db = getDb();
  const where = [];
  const params = [];
  if (value.animal_id) { where.push('r.animal_id = ?'); params.push(value.animal_id); }
  if (value.device_id) { where.push('r.device_id = ?'); params.push(value.device_id); }
  const sql = `SELECT r.*, d.device_id AS device_code, a.tag_id AS animal_tag
               FROM readings r
               LEFT JOIN devices d ON d.id = r.device_id
               LEFT JOIN animals a ON a.id = r.animal_id
               ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
               ORDER BY r.recorded_at DESC
               LIMIT ?`;
  params.push(value.limit);
  const rows = db.prepare(sql).all(...params);
  res.json(rows);
});

router.get('/latest', authenticateJWT, (req, res) => {
  const { error, value } = Joi.object({ animal_id: Joi.number().integer().required() }).validate(req.query);
  if (error) return res.status(400).json({ error: error.message });
  const db = getDb();
  const row = db.prepare('SELECT * FROM readings WHERE animal_id = ? ORDER BY recorded_at DESC LIMIT 1').get(value.animal_id);
  if (!row) return res.status(404).json({ error: 'No readings' });
  res.json(row);
});

const readingSchema = Joi.object({
  animal_id: Joi.number().integer().required(),
  device_id: Joi.number().integer().required(),
  recorded_at: Joi.date().iso().default(() => new Date().toISOString()),
  temperature: Joi.number().precision(2).allow(null),
  heart_rate: Joi.number().integer().allow(null),
  activity: Joi.number().precision(2).allow(null),
  lat: Joi.number().allow(null),
  lon: Joi.number().allow(null)
});

router.post('/', authenticateJWT, requireRole('staff'), (req, res) => {
  const { error, value } = readingSchema.validate(req.body);
  if (error) return res.status(400).json({ error: error.message });
  const db = getDb();
  try {
    const stmt = db.prepare(`INSERT INTO readings (device_id, animal_id, recorded_at, temperature, heart_rate, activity, lat, lon)
                             VALUES (?,?,?,?,?,?,?,?)`);
    const info = stmt.run(value.device_id, value.animal_id, value.recorded_at, value.temperature, value.heart_rate, value.activity, value.lat, value.lon);
    const created = db.prepare('SELECT * FROM readings WHERE id = ?').get(info.lastInsertRowid);
    evaluateAlerts(created, db);
    res.status(201).json(created);
  } catch (e) {
    res.status(500).json({ error: 'Failed to create reading' });
  }
});

const ingestSchema = Joi.object({
  device_id: Joi.string().alphanum().required(),
  recorded_at: Joi.date().iso().default(() => new Date().toISOString()),
  temperature: Joi.number().precision(2).allow(null),
  heart_rate: Joi.number().integer().allow(null),
  activity: Joi.number().precision(2).allow(null),
  lat: Joi.number().allow(null),
  lon: Joi.number().allow(null)
});

router.post('/ingest', (req, res) => {
  const apiKey = req.headers['x-api-key'];
  const deviceCode = req.headers['x-device-id'] || req.body.device_id;
  if (!apiKey || !deviceCode) return res.status(401).json({ error: 'Missing device credentials' });
  const { error, value } = ingestSchema.validate({ ...req.body, device_id: deviceCode });
  if (error) return res.status(400).json({ error: error.message });
  const db = getDb();
  const device = db.prepare('SELECT * FROM devices WHERE device_id = ?').get(deviceCode);
  if (!device) return res.status(401).json({ error: 'Unknown device' });
  const ok = bcrypt.compareSync(apiKey, device.api_key_hash);
  if (!ok) return res.status(401).json({ error: 'Invalid API key' });
  try {
    db.prepare('UPDATE devices SET last_seen = CURRENT_TIMESTAMP WHERE id = ?').run(device.id);
    const stmt = db.prepare(`INSERT INTO readings (device_id, animal_id, recorded_at, temperature, heart_rate, activity, lat, lon)
                             VALUES (?,?,?,?,?,?,?,?)`);
    const info = stmt.run(device.id, device.animal_id || null, value.recorded_at, value.temperature, value.heart_rate, value.activity, value.lat, value.lon);
    const created = db.prepare('SELECT * FROM readings WHERE id = ?').get(info.lastInsertRowid);
    evaluateAlerts(created, db, device);
    res.status(201).json({ success: true, id: created.id });
  } catch (e) {
    res.status(500).json({ error: 'Failed to ingest reading' });
  }
});

function evaluateAlerts(reading, db, device) {
  if (!reading) return;
  const alerts = [];
  if (typeof reading.temperature === 'number') {
    if (reading.temperature > 40) alerts.push({ type: 'fever', severity: 'high', message: `High temperature ${reading.temperature}°C` });
    if (reading.temperature < 35) alerts.push({ type: 'hypothermia', severity: 'high', message: `Low temperature ${reading.temperature}°C` });
  }
  if (typeof reading.heart_rate === 'number') {
    if (reading.heart_rate > 120) alerts.push({ type: 'tachycardia', severity: 'medium', message: `High heart rate ${reading.heart_rate} bpm` });
    if (reading.heart_rate < 30) alerts.push({ type: 'bradycardia', severity: 'medium', message: `Low heart rate ${reading.heart_rate} bpm` });
  }
  for (const a of alerts) {
    db.prepare('INSERT INTO alerts (animal_id, device_id, type, severity, message) VALUES (?,?,?,?,?)')
      .run(reading.animal_id || null, reading.device_id || (device ? device.id : null), a.type, a.severity, a.message);
  }
}

export default router;