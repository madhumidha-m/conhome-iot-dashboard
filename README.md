# ConHome: Smart Home Dashboard

A full-stack smart home website to manage rooms and appliances, switch devices on or off, monitor electricity usage from ESP32 devices, and set simple automation rules.

> > **Team project** built by [Madhumidha M](https://github.com/madhumidha-m) and [Gopika S](https://github.com/Gopika-s-alt) during an internship at Tarcin Robotic LLP. This repository is a cleaned-up copy with a database setup script and documentation.
## Features

- **Authentication:** sign-up with email OTP verification, login, forgot / reset password (JWT + bcrypt-hashed passwords).
- **Rooms and appliances:** add, rename and delete rooms and appliances; switch appliances on or off.
- **Energy monitoring:** ESP32 devices post current, power, energy (kWh) and cost to the API; the website shows them as charts.
- **Device enrollment:** register an ESP32 by device ID, or scan its QR code.
- **Automation rules:** for example, "if temperature is above 30, turn the fan on".
- **Members and roles:** the home owner can add members with different roles.
- **Notifications and settings:** alerts panel and home name setting.

## Tech stack

| Part | Technology |
|------|------------|
| Frontend | React 18, Vite, React Router, Recharts, html5-qrcode, jsQR |
| Backend | Node.js, Express, JSON Web Tokens, bcrypt, Nodemailer |
| Database | PostgreSQL (3 databases: `autohome`, `register`, `enroll_db`) |
| Hardware | ESP32 devices send readings to `POST /api/current` |

## Project structure

```
src/          React app (pages, components, context)
backend/
  server.js     Express app and routes
  routes/       auth, rooms, appliances, automation, members, settings, alerts, enroll, register, current
  setup_db.js   Creates the databases, tables and sample devices
  .env.example  Copy to .env and fill in your values
```

## Run locally

You need **Node.js 18+** and **PostgreSQL** installed.

**1. Backend**

```bash
cd backend
npm install
copy .env.example .env        # Mac/Linux: cp .env.example .env
```

Open `backend/.env` and set `DB_PASSWORD` (your PostgreSQL password) and a long random `JWT_SECRET`. Then:

```bash
npm run setup-db              # creates databases, tables and sample devices
npm start                     # API runs on http://localhost:4000
```

**2. Frontend** (in a second terminal, from the project root)

```bash
npm install
npm run dev                   # opens on http://localhost:5173
```

**Email OTP:** if `EMAIL_USER` / `EMAIL_PASS` are empty in `.env`, the OTP is printed in the backend terminal, so you can sign up without setting up email. To send real emails, use a Gmail account with an app password.

**Try the devices:** after logging in, enroll one of the sample device IDs `ESP32_DEMO_001`, `ESP32_DEMO_002` or `ESP32_DEMO_003`. You can simulate an ESP32 reading with:

```bash
curl -X POST http://localhost:4000/api/current -H "Content-Type: application/json" \
  -d '{"device_id":"ESP32_DEMO_001","current":0.42,"power":96.6,"energy_kwh":0.12,"cost":0.9}'
```

## API overview

| Endpoint | Purpose |
|----------|---------|
| `POST /api/auth/register`, `/verify-otp`, `/login` | Sign-up, OTP check, login |
| `POST /api/auth/forgot-password`, `/verify-reset-otp`, `/reset-password` | Password reset |
| `/api/rooms`, `/api/appliances` | Rooms and appliances (CRUD, toggle) |
| `/api/automation` | Automation rules |
| `/api/enroll`, `/api/register/validate/:deviceId` | ESP32 enrollment |
| `/api/current` | Energy readings (ESP32 POST, user GET) |
| `/api/members`, `/api/settings`, `/api/alerts` | Members, settings, notifications |

## Contributors

| Name | GitHub |
|------|--------|
| Madhumidha M | [@madhumidha-m](https://github.com/madhumidha-m) |
| Gopika S | [@Gopika-s-alt](https://github.com/Gopika-s-alt) |

## Notes

- Never commit `backend/.env`. It is listed in `.gitignore`.
- The app has not been publicly hosted yet.
