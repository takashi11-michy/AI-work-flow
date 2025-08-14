import express from 'express';
import { stringify } from 'csv-stringify/sync';
import PDFDocument from 'pdfkit';
import { getDb } from '../db.js';
import { authenticateJWT, requireRole } from '../auth.js';

const router = express.Router();

router.use(authenticateJWT);

router.get('/readings.csv', requireRole('staff'), (req, res) => {
  const db = getDb();
  const rows = db.prepare(`SELECT r.recorded_at, a.tag_id AS animal_tag, d.device_id AS device_code, r.temperature, r.heart_rate, r.activity, r.lat, r.lon
                           FROM readings r
                           LEFT JOIN animals a ON a.id = r.animal_id
                           LEFT JOIN devices d ON d.id = r.device_id
                           ORDER BY r.recorded_at DESC LIMIT 1000`).all();
  const csv = stringify(rows, { header: true });
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="readings.csv"');
  res.send(csv);
});

router.get('/summary.pdf', requireRole('staff'), (req, res) => {
  const db = getDb();
  const stats = {
    animals: db.prepare('SELECT COUNT(*) as c FROM animals').get().c,
    devices: db.prepare('SELECT COUNT(*) as c FROM devices').get().c,
    alerts_open: db.prepare('SELECT COUNT(*) as c FROM alerts WHERE resolved_at IS NULL').get().c,
    readings_24h: db.prepare("SELECT COUNT(*) as c FROM readings WHERE recorded_at >= datetime('now', '-1 day')").get().c
  };
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="summary.pdf"');
  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  doc.pipe(res);
  doc.fontSize(20).text('Smart Livestock Tracker - Summary Report', { align: 'center' });
  doc.moveDown();
  doc.fontSize(12).text(`Generated: ${new Date().toLocaleString()}`);
  doc.moveDown();
  doc.text(`Animals: ${stats.animals}`);
  doc.text(`Devices: ${stats.devices}`);
  doc.text(`Open Alerts: ${stats.alerts_open}`);
  doc.text(`Readings (last 24h): ${stats.readings_24h}`);
  doc.end();
});

export default router;