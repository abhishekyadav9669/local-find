const {test} = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const passwordReset = require('../routes/passwordReset');

test('reset codes use a digest, have an attempt limit and can be consumed once', async context => {
  const routes = new Map();
  const emails = [];
  const counters = new Map();
  const limits = mongoose.model('PasswordResetLimit');
  context.mock.method(limits, 'findOneAndUpdate', async ({_id}) => {
    const count = (counters.get(_id) || 0) + 1;
    counters.set(_id, count);
    return {count};
  });
  const account = {_id:'test-user', email:'user@example.test'};
  const select = value => ({select: () => ({lean: async () => value && {...value}})});
  const User = {
    findOne: ({email}) => select(email === account.email ? account : null),
    async updateOne(filter, change) {
      if (filter.$or && account.otpSentAt &&
        account.otpSentAt > filter.$or[1].otpSentAt.$lte) return {modifiedCount:0};
      if (filter.resetOtp && filter.resetOtp !== account.resetOtp) return {modifiedCount:0};
      Object.assign(account, change.$set || {});
      for (const key of Object.keys(change.$unset || {})) delete account[key];
      return {modifiedCount:1};
    },
    findOneAndUpdate(filter) {
      if (filter.email !== account.email || !account.otpExpiry ||
        account.otpExpiry <= filter.otpExpiry.$gt || account.otpAttempts >= filter.otpAttempts.$lt) return select(null);
      account.otpAttempts += 1;
      return select(account);
    },
  };
  passwordReset({post:(path,handler)=>routes.set(path,handler)}, {
    User, secret:'test-secret', env:{SMTP_USER:'sender@example.test',SMTP_PASS:'test-only'},
    createTransport:()=>({sendMail:async message=>emails.push(message)}),
  });
  const submit = (path, body) => new Promise((resolve, reject) => {
    routes.get(path)({body,ip:'127.0.0.1'},{json:resolve},reject);
  });
  const body = {email:account.email,newPassword:'sample-test-password'};
  await submit('/send-otp', body);
  await submit('/send-otp', body);
  assert.equal(emails.length, 1);
  const otp = emails[0].text.match(/\b\d{6}\b/)[0];
  assert.match(account.resetOtp,/^[a-f0-9]{64}$/);
  assert.notEqual(account.resetOtp,otp);

  const wrongCode = otp === '111111' ? '222222' : '111111';
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await assert.rejects(submit('/reset-password', {...body,otp:wrongCode}), {status:400});
  }
  await assert.rejects(submit('/reset-password', {...body,otp}), {status:400});
  account.otpSentAt = new Date(Date.now()-120000);
  await submit('/send-otp', body);
  const currentOtp = emails.at(-1).text.match(/\b\d{6}\b/)[0];
  await submit('/reset-password', {...body,otp:currentOtp});
  assert.ok(await bcrypt.compare(body.newPassword,account.password));
  assert.equal(account.resetOtp,undefined);
  await assert.rejects(submit('/reset-password', {...body,otp:currentOtp}), {status:400});
});

