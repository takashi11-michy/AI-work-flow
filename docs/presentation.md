# Smart Livestock Tracker - Presentation (15 Slides Max)

1. Problem & Context (Mbarara)
- Livestock losses from disease, late detection, theft
- Limited vet coverage; need affordable monitoring

2. Solution Overview
- IoT wearables + dashboard for health, location, alerts

3. Architecture
- Devices -> REST ingest -> DB -> Dashboard, Reports

4. Frontend (Web)
- HTML/CSS/JS, responsive cards, auth, lists & actions

5. Backend (API)
- Node.js Express, JWT auth, role-based access

6. Database Schema
- Users, Farms, Animals, Devices, Readings, Alerts

7. Device Ingestion
- Per-device API key, rate limit, data validation

8. Health Analytics
- Threshold rules (temp, HR), auto-alerts

9. Reporting
- CSV export, PDF summary

10. Security
- Helmet, CORS, bcrypt, JWT, validation, least privilege

11. Demo Plan
- Login, add animal/device, ingest reading, resolve alert

12. Deployment
- Node on VM/PM2; SQLite volume; .env; backups

13. Scalability
- Swap SQLite->Postgres; queue ingestion; caching

14. Cost & Sustainability
- Low-power devices; offline-first; training

15. Roadmap
- Geofencing, ML anomaly detection, SMS alerts