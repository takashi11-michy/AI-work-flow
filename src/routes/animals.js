import express from 'express';
import Joi from 'joi';
import { getDb } from '../db.js';
import { authenticateJWT, requireRole } from '../auth.js';

const router = express.Router();

const animalSchema = Joi.object({
  tag_id: Joi.string().alphanum().min(3).max(32).required(),
  name: Joi.string().allow('', null),
  species: Joi.string().valid('cattle','goat','sheep','pig','chicken').default('cattle'),
  breed: Joi.string().allow('', null),
  sex: Joi.string().valid('male','female','unknown').default('unknown'),
  dob: Joi.date().iso().allow(null),
  farm_id: Joi.number().integer().allow(null),
  status: Joi.string().valid('active','inactive','sold','deceased').default('active')
});

const updateAnimalSchema = animalSchema.fork(['tag_id'], (s) => s.optional());

router.use(authenticateJWT);

router.get('/', (req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM animals ORDER BY created_at DESC').all();
  res.json(rows);
});

router.get('/:id', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM animals WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json(row);
});

router.post('/', requireRole('staff'), (req, res) => {
  const { error, value } = animalSchema.validate(req.body);
  if (error) return res.status(400).json({ error: error.message });
  const db = getDb();
  try {
    const stmt = db.prepare(`INSERT INTO animals (tag_id, name, species, breed, sex, dob, farm_id, status) VALUES (?,?,?,?,?,?,?,?)`);
    const info = stmt.run(value.tag_id, value.name || null, value.species, value.breed || null, value.sex, value.dob || null, value.farm_id || null, value.status);
    const created = db.prepare('SELECT * FROM animals WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json(created);
  } catch (e) {
    if (String(e).includes('UNIQUE')) return res.status(409).json({ error: 'tag_id already exists' });
    res.status(500).json({ error: 'Failed to create animal' });
  }
});

router.put('/:id', requireRole('staff'), (req, res) => {
  const { error, value } = updateAnimalSchema.validate(req.body);
  if (error) return res.status(400).json({ error: error.message });
  const db = getDb();
  const existing = db.prepare('SELECT * FROM animals WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  const updated = { ...existing, ...value };
  try {
    const stmt = db.prepare(`UPDATE animals SET tag_id=?, name=?, species=?, breed=?, sex=?, dob=?, farm_id=?, status=? WHERE id=?`);
    stmt.run(updated.tag_id, updated.name, updated.species, updated.breed, updated.sex, updated.dob, updated.farm_id, updated.status, req.params.id);
    const row = db.prepare('SELECT * FROM animals WHERE id = ?').get(req.params.id);
    res.json(row);
  } catch (e) {
    if (String(e).includes('UNIQUE')) return res.status(409).json({ error: 'tag_id already exists' });
    res.status(500).json({ error: 'Failed to update animal' });
  }
});

router.delete('/:id', requireRole('admin'), (req, res) => {
  const db = getDb();
  const info = db.prepare('DELETE FROM animals WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Not found' });
  res.json({ success: true });
});

export default router;