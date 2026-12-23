const db = require('./db');
const {hashPassword} = require('./auth');
const username = process.argv[2] || 'admin';
const password = process.argv[3];
if (!password || password.length < 12) {
  console.error('Usage: npm run reset-admin -- admin "A-long-password-12+"');
  process.exit(1);
}
const {salt,hash}=hashPassword(password);
db.prepare(`INSERT INTO users(username,password_hash,salt) VALUES(?,?,?)
 ON CONFLICT(username) DO UPDATE SET password_hash=excluded.password_hash,salt=excluded.salt`).run(username,hash,salt);
console.log(`Password updated for ${username}`);
