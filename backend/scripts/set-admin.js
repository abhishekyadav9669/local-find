require('dotenv').config();
const mongoose = require('mongoose');
async function main() {
    const email = process.argv[2]?.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Usage: npm run set-admin -- registered@email.com');
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/local-find-db', { serverSelectionTimeoutMS: 5000 });
    const result = await mongoose.connection.collection('users').updateOne({ email: { $regex: `^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } }, { $set: { role: 'admin' } });
    if (!result.matchedCount) throw new Error('No registered account found for this email. Register first, then run this command again.');
    console.log(`Admin access enabled for ${email}. Log in again to refresh the account role.`);
}
main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
