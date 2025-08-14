# Smart Livestock Tracker - Technical Report (<=10 pages)

## 1. Introduction
Problem in Mbarara: early disease detection, productivity, losses. Goals: affordable IoT health monitoring, alerts, reporting.

## 2. System Architecture
- Client: HTML/CSS/JS single-page dashboard
- Server: Node.js (Express) REST API
- Database: SQLite (relational, file-based)
- Ingestion: Device POST with API key
- Auth: JWT bearer tokens, RBAC (admin/staff/viewer)

## 3. Data Model
- users(id, name, email, password_hash, role)
- farms(id, name, district, lat, lon)
- animals(id, tag_id, species, ...)
- devices(id, device_id, api_key_hash, animal_id, ...)
- readings(id, device_id, animal_id, recorded_at, temperature, heart_rate, activity, lat, lon)
- alerts(id, animal_id, device_id, type, severity, message, created_at, resolved_at)

## 4. API Design
Endpoints grouped by auth, animals, devices, readings, alerts, reports. Validation with Joi. Errors JSON. Rate limiting.

## 5. Security
- Password hashing (bcrypt)
- JWT with expiry
- Helmet headers, CORS, rate limits
- Input validation
- Least privilege roles
- Per-device API keys

## 6. Analytics & Alerts
Rules: temp >40°C fever, <35°C hypothermia; HR >120 or <30. Inserts alerts automatically.

## 7. Reporting
- CSV export of readings
- PDF summary with key stats

## 8. Deployment
- Environment via .env
- Node + PM2 or Docker
- Persist db volume; backups
- HTTPS via reverse proxy (Nginx/Caddy)

## 9. Testing
- Seed script, manual API tests via frontend and curl
- Future: add Jest + supertest

## 10. Future Work
- Postgres, message queue for ingestion
- Geofencing, SMS/USSD alerts
- ML anomaly detection, dashboards