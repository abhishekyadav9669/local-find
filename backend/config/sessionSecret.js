const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');

module.exports = function sessionSecret() {
    if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
    if (process.env.NODE_ENV === 'production') throw new Error('Set JWT_SECRET before starting the production server.');
    const directory = path.join(__dirname, '../.local');
    const file = path.join(directory, 'jwt-secret');
    fs.mkdirSync(directory, { recursive: true });
    try { fs.writeFileSync(file, randomBytes(48).toString('hex'), { flag: 'wx', mode: 0o600 }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    return fs.readFileSync(file, 'utf8').trim();
};
