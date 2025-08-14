# Smart Livestock Tracker (Mbarara)

Full-stack IoT dashboard to monitor livestock health. Frontend: HTML/CSS/JS. Backend: Node.js (Express) + SQLite.

## Quick start

1. Copy `.env.example` to `.env` and adjust values
2. Install deps and seed

```bash
npm i
npm run seed
npm run dev
```

Visit http://localhost:3000

Login with: `admin@example.com` / `password123`

## API overview

- Auth: `POST /api/auth/register` (first admin), `POST /api/auth/login`, `GET /api/auth/me`
- Animals: `GET/POST /api/animals`, `GET/PUT/DELETE /api/animals/:id`
- Devices: `GET/POST /api/devices`, `POST /api/devices/:id/rotate-key`, `PUT/DELETE /api/devices/:id`
- Readings: `GET /api/readings`, `GET /api/readings/latest?animal_id=1`, `POST /api/readings` (staff), `POST /api/readings/ingest` (device)
- Alerts: `GET /api/alerts?unresolved=true`, `POST /api/alerts/:id/resolve`
- Reports: `GET /api/reports/readings.csv`, `GET /api/reports/summary.pdf`

Device ingest headers: `x-device-id`, `x-api-key`

## Database schema

Tables: `users`, `farms`, `animals`, `devices`, `readings`, `alerts`

## Security

- JWT auth, role-based access (`admin`, `staff`, `viewer`)
- Helmet, CORS, rate limiting
- Per-device API keys (bcrypt hashed)
- Input validation with Joi

## Reporting

- CSV export for readings
- PDF summary report

## Deployment

- Docker or Node PM2
- Set `NODE_ENV=production`, strong `JWT_SECRET`, restrict `CORS_ORIGIN`
- Persist `db/livestock.db` volume

## Slides and Report

- See `docs/` for template files
