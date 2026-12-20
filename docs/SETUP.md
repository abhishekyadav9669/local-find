# Run LocalFind locally

Use **Node.js 24** (tested with 24.13.0 and npm 11.6.2) and a running local MongoDB Community server (tested with 8.3.11) on port **27017**. Git is optional if you download a ZIP. Commands below use Windows PowerShell. The demo does not need ngrok, a custom domain, payment credentials or access to your location.

## 1. Get the project

```powershell
git clone https://github.com/abhishekyadav9669/local-find.git
cd local-find
```

Alternatively, choose **Code → Download ZIP**, extract the archive, then open a terminal in the extracted folder containing **backend**, **frontend** and **shared**. Both terminals below start in that folder.

## 2. Prepare the backend and demo

```powershell
cd backend
npm ci
Copy-Item .env.example .env
npm run demo:seed
npm start
```

Copy the environment example on a **fresh install**. Keep an existing configured environment file. Start MongoDB before running the seed. The example targets `mongodb://127.0.0.1:27017/localfind_recruiter_demo`. The seed only accepts a local database with that exact name. **Reseeding replaces its fixture records**, including walkthrough stock edits.

Expect **3 shops, 27 products and 2 sample orders**, followed by a server listening on **5002** and a MongoDB connection message. Leave this terminal running.

## 3. Start the frontend in a second terminal

```powershell
cd frontend
npm ci
npm run dev
```

Open **http://localhost:5173/recruiter-demo.html**. Choose **Use fictional demo location**, then **Compare sugar prices**. Expect three offers within 3 km. Keep the same browser origin throughout the walkthrough so it retains the demo location.

Development defaults to an API on port 5002. For a different backend port, set `PORT` in the backend and `VITE_API_URL` in the frontend environment before starting Vite.

## Demo sign-in

| Role | Email | Entry |
| --- | --- | --- |
| Customer | customer@localfind.test | /login |
| Campus Corner shopkeeper | shopkeeper@localfind.test | /login → shop dashboard |
| Platform administrator | admin@localfind.test | /admin/login |

The local fixture password is **LocalFindDemo!2026**. These accounts are for a disposable database. To use another fixture password, set `DEMO_PASSWORD` before seeding. Do not deploy these accounts with the sample password.

## Serve the built website from Express

From the project root, after installing both sets of dependencies:

```powershell
cd frontend
npm run build
cd ../backend
$env:NODE_ENV='production'
$env:JWT_SECRET = node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
npm start
```

Stop the development backend if it is using the same port. Open **http://localhost:5002/recruiter-demo.html**. A new secret invalidates old login sessions. For repeated production runs, keep one private, persistent `JWT_SECRET` in the backend environment. Rebuild after changing frontend code.

## Optional services

| Feature | Backend configuration | Available without it |
| --- | --- | --- |
| Road distance and delivery quote | OLA_MAPS_API_KEY | Browse, compare straight-line distances, manage stock and use the bag |
| Razorpay test checkout | RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET; road routing and merchant online payments also required | Seeded order history and local commerce tests |
| Gemini shopping and photo recognition | GEMINI_API_KEY and a supported model for the account | Basic product requests and catalogue matching |
| AI photo editing | PHOTO_AI_PROVIDER and matching Cloudflare, Gemini or OpenAI backend credentials | Upload the original product photo and inspect the studio |
| Local background cleanup | Run `npm run setup-photos` in backend to obtain the optional model | Other catalogue operations |
| Password-reset email | SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM | Demo email/password login |

[Backend environment example](../backend/.env.example) · [Frontend environment example](../frontend/.env.example) · [Walkthrough](WALKTHROUGH.md)

