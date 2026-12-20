const {createHmac, randomInt, timingSafeEqual} = require('node:crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const nodemailer = require('nodemailer');
const {fail, wrap} = require('../middleware/access');

const minute = 60000;
const resendDelay = minute;
const codeLifetime = 10 * minute;
const maxAttempts = 5;
const schema = new mongoose.Schema({_id: String, count: Number, expiresAt: Date});
schema.index({expiresAt: 1}, {expireAfterSeconds: 0});
const Limit = mongoose.model('PasswordResetLimit', schema);

module.exports = function passwordReset(app, {User, secret, env = process.env, createTransport = nodemailer.createTransport}) {
  const transporter = env.SMTP_USER && env.SMTP_PASS && createTransport({
    host: env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(env.SMTP_PORT || 465),
    secure: Number(env.SMTP_PORT || 465) === 465,
    requireTLS: true,
    auth: {user: env.SMTP_USER, pass: env.SMTP_PASS},
  });
  const digest = value => createHmac('sha256', secret).update(value).digest('hex');
  const otpDigest = (id, otp) => digest('reset:' + id + ':' + otp);
  const response = 'If that account can receive mail, a reset code will arrive shortly.';
  function emailFrom(body) {
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid email address.');
    return email;
  }
  async function limit(scope, value, now, window, maximum) {
    const start = Math.floor(now / window) * window;
    const _id = digest(scope + ':' + value + ':' + start);
    const update = {$inc: {count: 1}, $setOnInsert: {expiresAt: new Date(start + window)}};
    let row;
    try {
      row = await Limit.findOneAndUpdate({_id}, update, {upsert: true, returnDocument: 'after'});
    } catch (error) {
      if (error.code !== 11000) throw error;
      row = await Limit.findOneAndUpdate({_id}, update, {returnDocument: 'after'});
    }
    if (!row || row.count > maximum) fail(429, 'Too many reset requests. Please try again later.');
  }

  app.post('/send-otp', wrap(async (req, res) => {
    const email = emailFrom(req.body);
    if (!transporter) fail(503, 'Password reset email is temporarily unavailable.');
    const now = Date.now();
    await limit('send-ip', req.ip || '', now, 15 * minute, 30);
    await limit('send-email', email.toLowerCase(), now, 15 * minute, 4);
    const user = await User.findOne({email, blocked: {$ne: true}}).select('_id email').lean();
    if (!user) return res.json({message: response});
    const otp = String(randomInt(100000, 1000000));
    const code = otpDigest(user._id, otp);
    const updated = await User.updateOne({_id: user._id, blocked: {$ne: true}, $or: [
      {otpSentAt: null}, {otpSentAt: {$lte: new Date(now - resendDelay)}},
    ]}, {$set: {resetOtp: code, otpExpiry: new Date(now + codeLifetime), otpSentAt: new Date(now), otpAttempts: 0}});
    if (!updated.modifiedCount) return res.json({message: response});
    try {
      await transporter.sendMail({
        from: env.SMTP_FROM || env.SMTP_USER, to: user.email, subject: 'Local Find password reset',
        text: 'Your Local Find reset code is ' + otp + '. It is valid for 10 minutes.',
      });
    } catch {
      await User.updateOne({_id: user._id, resetOtp: code}, {$unset: {resetOtp: '', otpExpiry: '', otpSentAt: '', otpAttempts: ''}});
      console.warn('Password reset email could not be sent.');
    }
    res.json({message: response});
  }));

  app.post('/reset-password', wrap(async (req, res) => {
    const email = emailFrom(req.body);
    const {otp, newPassword} = req.body;
    if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) fail(400, 'Enter the 6-digit reset code.');
    if (typeof newPassword !== 'string' || newPassword.length < 8 || Buffer.byteLength(newPassword) > 72) {
      fail(400, 'Use at least 8 characters and keep the password within 72 bytes.');
    }
    const now = Date.now();
    await limit('verify-ip', req.ip || '', now, 15 * minute, 60);
    const user = await User.findOneAndUpdate({
      email, blocked: {$ne: true}, otpExpiry: {$gt: new Date(now)}, otpAttempts: {$lt: maxAttempts},
    }, {$inc: {otpAttempts: 1}}, {returnDocument: 'after'}).select('+resetOtp').lean();
    const expected = user?.resetOtp;
    if (typeof expected !== 'string' || !/^[a-f0-9]{64}$/.test(expected) ||
      !timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(otpDigest(user._id, otp), 'hex'))) {
      fail(400, 'The code is invalid or expired. Request a new code if needed.');
    }
    const password = await bcrypt.hash(newPassword, 10);
    const result = await User.updateOne({_id: user._id, blocked: {$ne: true}, resetOtp: user.resetOtp, otpExpiry: {$gt: new Date()}},
      {$set: {password}, $unset: {resetOtp: '', otpExpiry: '', otpAttempts: ''}});
    if (!result.modifiedCount) fail(400, 'The code is invalid or expired. Request a new code if needed.');
    res.json({message: 'Password successfully changed.'});
  }));
};
