import { getDb, initSchema } from '../src/db.js';
import { hashPassword } from '../src/auth.js';

initSchema();
const db = getDb();

db.prepare('DELETE FROM users').run();
db.prepare('DELETE FROM animals').run();
db.prepare('DELETE FROM devices').run();
db.prepare('DELETE FROM readings').run();
db.prepare('DELETE FROM alerts').run();

db.prepare('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)')
  .run('Admin User', 'admin@example.com', hashPassword('password123'), 'admin');

db.prepare("INSERT INTO animals (tag_id, name, species, sex, status) VALUES ('UG-MBA-001','Ankole 1','cattle','female','active')").run();
db.prepare("INSERT INTO animals (tag_id, name, species, sex, status) VALUES ('UG-MBA-002','Ankole 2','cattle','male','active')").run();

console.log('Seed complete. Admin: admin@example.com / password123');