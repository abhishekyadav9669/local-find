const assert = require('node:assert/strict');
const axios = require('axios');
const webpush = require('web-push');
const {seedFixture,testSecret} = require('./fixture');

function localHttp(value) {
    const url = new URL(value);
    assert.ok(url.protocol === 'http:' && url.hostname === '127.0.0.1',
        'The local app fixture only permits HTTP requests to loopback.');
}

async function startLocalAppFixture() {
    const data = await seedFixture();
    const volatileKeys = webpush.generateVAPIDKeys();
    const configuration = {
        NODE_ENV:'test', JWT_SECRET:testSecret, ALLOW_LEGACY_TEST_CHECKOUT:'true',
        SMTP_USER:'', SMTP_PASS:'', OLA_MAPS_API_KEY:'offline-fixture',
        RAZORPAY_KEY_ID:'', RAZORPAY_KEY_SECRET:'', RAZORPAY_WEBHOOK_SECRET:'',
        GEMINI_API_KEY:'', GOOGLE_API_KEY:'', OPENAI_API_KEY:'', CLOUDFLARE_AI_API_TOKEN:'',
        VAPID_PUBLIC_KEY:volatileKeys.publicKey, VAPID_PRIVATE_KEY:volatileKeys.privateKey,
        VAPID_SUBJECT:'mailto:fixture@example.test',
    };
    const previous = Object.fromEntries(Object.keys(configuration).map(key => [key,process.env[key]]));
    Object.assign(process.env,configuration);
    const originalFetch = global.fetch;
    const originalPush = webpush.sendNotification;
    global.fetch = (input,options) => {
        localHttp(typeof input === 'string' || input instanceof URL ? input : input.url);
        return originalFetch(input,{...options,redirect:'error'});
    };
    webpush.sendNotification = async () => {throw new Error('External notifications are disabled in the local fixture.');};
    const interceptor = axios.interceptors.request.use(options => {
        localHttp(new URL(options.url,options.baseURL));
        return {...options,maxRedirects:0,proxy:false};
    });
    let server;
    async function stop() {
        try {
            if (server) {
                server.closeAllConnections();
                await new Promise((resolve,reject) => server.close(error => error ? reject(error) : resolve()));
            }
            await data.stop();
        } finally {
            global.fetch = originalFetch;
            webpush.sendNotification = originalPush;
            axios.interceptors.request.eject(interceptor);
            for (const [key,value] of Object.entries(previous)) {
                if (value === undefined) delete process.env[key];
                else process.env[key] = value;
            }
        }
    }
    try {
        const app = require('../server');
        server = app.listen(0,'127.0.0.1');
        await new Promise((resolve,reject) => {
            server.once('listening',resolve);
            server.once('error',reject);
        });
        const base = 'http://127.0.0.1:' + server.address().port;
        async function request(route, {body,...options} = {}) {
            const response = await fetch(base+route,{...options,
                headers:{'Content-Type':'application/json',...options.headers},
                body:body === undefined ? undefined : JSON.stringify(body),
            });
            return {status:response.status,data:await response.json()};
        }
        const login = async email => {
            const result = await request('/login',{method:'POST',body:{email,password:data.password}});
            assert.equal(result.status,200,'Test account sign-in failed.');
            return result.data;
        };
        return {...data,base,request,stop,owner:await login('owner@example.test'),
            other:await login('other@example.test'),admin:await login('admin@example.test')};
    } catch (error) {
        await stop();
        throw error;
    }
}

module.exports = {startLocalAppFixture};
