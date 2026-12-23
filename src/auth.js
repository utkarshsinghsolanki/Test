const crypto = require('crypto');
const db = require('./db');

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}
function verifyPassword(password, salt, expected) {
  const actual = Buffer.from(hashPassword(password, salt).hash, 'hex');
  const wanted = Buffer.from(expected, 'hex');
  return actual.length === wanted.length && crypto.timingSafeEqual(actual, wanted);
}
function ensureAdmin() {
  const existing = db.prepare('SELECT id FROM users WHERE username=?').get('admin');
  if (!existing) {
    const password = process.env.ADMIN_PASSWORD || 'ChangeMe123!';
    const {salt, hash} = hashPassword(password);
    db.prepare('INSERT INTO users(username,password_hash,salt) VALUES(?,?,?)').run('admin', hash, salt);
    console.log('Created default admin account: admin / ' + password);
    console.log('CHANGE THIS PASSWORD before using real business data.');
  }
}
function requireAuth(req, res, next) {
  if (req.session && req.session.user) return next();
  res.status(401).json({error:'Authentication required'});
}
module.exports = {hashPassword, verifyPassword, ensureAdmin, requireAuth};
