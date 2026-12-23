# AgriNexis API Server

Django 5 + Django REST Framework + SimpleJWT backend for AgriNexis.

## Local ports

| Service | Port |
|---------|------|
| **Backend (this server)** | 8003 |
| Web client (`../client`) | 8001 |
| Mobile Expo (`../mobile`) | 8002 |

> **Multi-project dev:** If [FYP](D:/FYP) or another Django app uses **:8000**, keep AgriNexis on **:8003** so both can run at once.

## Requirements

- Python 3.11+
- MySQL 8+
- Virtual environment (recommended)

## Setup

```bash
cd server
python -m venv .venv

# Windows
.venv\Scripts\activate

# macOS / Linux
source .venv/bin/activate

pip install -r requirements/dev.txt
```

Create the database:

```sql
CREATE DATABASE agrinexis CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Copy environment template and edit values:

```bash
cp .env.example .env
```

Run migrations and seed the admin user:

```bash
python manage.py migrate
python manage.py seed_admin
python manage.py runserver
# → defaults to http://127.0.0.1:8003 (not :8000)
# Phones / LAN: python manage.py runserver 0.0.0.0:8003
# Or: .\runserver.ps1  /  .\run_mobile_api.ps1
```

From the **repo root**, prefer:

```bash
npm run free-ports
npm run dev:api
# or Windows: .\dev.ps1 -Api
```

Django admin (session login for `ADMIN` users): http://localhost:8003/admin/

## SQLite fallback (local dev)

If MySQL is not installed yet, set in `server/.env`:

```
USE_SQLITE=True
```

Then run `migrate` and `seed_admin` as usual. Switch to MySQL for production by removing `USE_SQLITE` and configuring `DB_*` variables.

## MySQL on Windows

If `mysqlclient` fails to build, install [MySQL Connector/C](https://dev.mysql.com/downloads/connector/c/) or use PyMySQL as a fallback:

```bash
pip install pymysql
```

Add to `manage.py` before Django loads (development only):

```python
import pymysql
pymysql.install_as_MySQLdb()
```

## Auth API

| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/api/auth/register/` | POST | Public | Register as `USER` |
| `/api/auth/login/` | POST | Public | Login, returns user + JWT |
| `/api/auth/logout/` | POST | Bearer | Blacklist refresh token |
| `/api/auth/refresh/` | POST | Public | Refresh access token |
| `/api/auth/me/` | GET | Bearer | Current user |
| `/api/health/` | GET | Public | Health check |

### Examples

Register:

```bash
curl -X POST http://localhost:8003/api/auth/register/ \
  -H "Content-Type: application/json" \
  -d '{"full_name":"Jane Farmer","email":"jane@example.com","password":"SecurePass123!"}'
```

Login:

```bash
curl -X POST http://localhost:8003/api/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"email":"S2023065070@umt.edu.pk","password":"S2023065070"}'
```

Me:

```bash
curl http://localhost:8003/api/auth/me/ \
  -H "Authorization: Bearer <access_token>"
```


## Community API

Community endpoints use the same Django API as the web and Expo clients. All
Community endpoints require a JWT bearer token. New posts are published
immediately and appear in the authenticated Community feed. Posts are
newest-first and paginated. Authors can edit or delete their own published
posts; existing `ADMIN` and `MODERATOR` roles can review or remove content.
Pending or hidden posts are not returned by the regular feed or post-detail
endpoints; moderators and admins can access them through the moderation API.

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/community/posts/` | GET, POST | List visible posts or create a text/image post |
| `/api/community/posts/<id>/` | GET, PATCH, DELETE | Read or manage an owned post |
| `/api/community/posts/<id>/comments/` | GET, POST | List or add paginated comments |
| `/api/community/posts/<post-id>/comments/<comment-id>/` | PATCH, DELETE | Edit or delete own comment; moderators/admins can moderate comments |
| `/api/community/posts/<id>/like/` | POST, DELETE | Like or unlike a post |
| `/api/community/posts/<id>/flag/` | POST | Flag a post for review |
| `/api/community/challenge/active/` | GET | Read the active 500-liter challenge |
| `/api/community/challenge/contributions/` | POST, PUT, PATCH | Create or replace the signed-in user's total liters |
| `/api/community/leaderboard/` | GET | Rank challenge participants by contributed liters |
| `/api/community/moderation/posts/` | GET | List posts for moderator/admin review |
| `/api/community/moderation/posts/<id>/` | PATCH, DELETE | Approve, hide, or remove a post |

Post images are uploaded as `multipart/form-data` using the `image` field. In
development, uploaded media is served from Django's configured media root.
Images must be valid JPEG, PNG, or WebP files no larger than 5 MB. Send
`remove_image=true` when editing a post to remove its current image. Production
deployments need a media-serving or object-storage configuration.

The web and Expo Go Community screens use these same routes and JWT tokens. For
a physical phone, set `EXPO_PUBLIC_API_BASE_URL` to the computer's LAN IPv4
address, run `server/run_mobile_api.ps1`, and allow inbound TCP port 8003 through
Windows Firewall if prompted. Development settings add the computer's local
IPv4 addresses to `ALLOWED_HOSTS`, so API-returned absolute media URLs use the
same reachable host as the API request.

## AI Doctor API

All AI Doctor endpoints require the existing JWT Bearer access token. Prediction
uploads use `multipart/form-data`; accepted image formats are JPG, JPEG, and PNG,
up to 10 MB.

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/ai-doctor/predict/` | POST | Upload `image` and `selected_plant_name`; returns a prediction and matching disease information |
| `/api/ai-doctor/history/` | GET | List the authenticated user's prediction history |
| `/api/ai-doctor/history/<id>/` | GET | Retrieve one of the authenticated user's predictions |
| `/api/ai-doctor/diseases/` | GET | List disease information available in the database |

When no trained model adapter is configured, prediction returns HTTP 503 with
`error_code: "MODEL_NOT_CONFIGURED"` and does not create a history record. No
sample disease information is seeded; disease records can be maintained in
Django admin.

To connect a trained model, set `AI_DOCTOR_INFERENCE_SERVICE` to the dotted
Python path of a class implementing
`apps.ai_doctor.inference.PlantDiseaseInferenceService`. Its `predict(image,
plant_name)` method must return an `InferenceResult` with a disease name and a
confidence percentage from 0 to 100. The model runtime and trained weights are
not included in this repository.


## Environment variables

See `.env.example` for all keys. Never commit `.env` or real passwords.

| Variable | Purpose |
|----------|---------|
| `DJANGO_SECRET_KEY` | Secret key |
| `DB_*` | MySQL connection |
| `CORS_ALLOW_ALL_ORIGINS` | `True` (default) allows any origin; set `False` and use `CORS_ALLOWED_ORIGINS` in production |
| `CORS_ALLOWED_ORIGINS` | Comma-separated allowlist when `CORS_ALLOW_ALL_ORIGINS=False` |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_FULL_NAME` | `seed_admin` command |
| `AI_DOCTOR_INFERENCE_SERVICE` | Optional dotted path to a trained-model inference adapter |

## Project layout

```
server/
├── apps/users/          # Custom User model (ADMIN, USER, MODERATOR)
├── apps/authentication/ # JWT register/login/logout/refresh/me

├── apps/community/      # Community feed, moderation, challenge and leaderboard API

├── apps/ai_doctor/      # Disease information, prediction history, inference API

├── core/settings/       # base, development, production
└── requirements/
```


Future modules such as AI Doctor and IoT can be added under `apps/`.


## Frontend integration

The React client runs on **:8001** with `VITE_API_BASE_URL=http://localhost:8003` in `client/.env`. Mobile uses `EXPO_PUBLIC_API_BASE_URL` in `mobile/.env`.

## Notes

- Rate limiting for auth endpoints is not implemented yet.
- `ADMIN` users receive `is_staff=True` for Django admin access.
