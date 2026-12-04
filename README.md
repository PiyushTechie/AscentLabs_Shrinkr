# SHRINKR.

A full-stack URL shortener built with **Node.js** and **Express**. Paste a long URL, optionally pick a custom short alias, redirect visitors with HTTP `302`, and track click counts in real time.

---

## What It Does

- **URL Shortening (`POST /api/shorten`)**: Validates `http://` and `https://` URLs and generates a 6-character Base62 short code.
- **Custom Short Aliases**: Supports user-chosen aliases (`3–20` characters: letters, numbers, `-`, `_`), rejecting reserved paths and duplicate codes (`409 Conflict`).
- **Fast Redirects & Click Tracking (`GET /:code`)**: Increments the link's `clicks` counter and `lastClickedAt` timestamp, then redirects with `302 Found` (or renders a `404` page if unknown).
- **Link Management (`GET /api/links`, `DELETE /api/links/:code`)**: Lists all created links newest-first with live search filtering, one-click copy, and deletion.
- **Local JSON Persistence**: Stores link mappings atomically in `data/links.json` via `LinkStore` (`src/store.js`) with no external database setup required.
- **Interactive Web UI**: Served from `public/` with live client-side validation, GSAP `StrokeText` + `TruchetWeave` hero, and an animated dot-matrix logo footer.

---

## Tech Stack

- **Backend**: Node.js (ESM), Express `5.3.0`
- **Database**: MongoDB Atlas (`mongodb` `7.10.0` driver)
- **Frontend**: Vanilla HTML, CSS, ES Modules, GSAP `3.15.1`
- **Testing**: Node.js built-in test runner (`node --test`)
- **Package Manager**: `pnpm`

---

## How to Run It

### Prerequisites

- **Node.js** (v20+ recommended; tested on `v22.16.0`)
- **pnpm** (`npm install -g pnpm` if not already installed)

### 1. Install dependencies

```powershell
pnpm install
```

### 2. Configure MongoDB Atlas (`.env`)

Copy `.env.example` to `.env` and paste your MongoDB Atlas connection string:

```powershell
Copy-Item .env.example .env
```

Set `MONGODB_URI` in `.env`:

```env
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority&appName=shrinkr
MONGODB_DB_NAME=shrinkr
SESSION_SECRET=replace-with-a-long-random-secret-at-least-32-chars
```

### 3. Start the development server

```powershell
pnpm dev
```

Open **`http://localhost:3000`** in your browser.

If port `3000` is already in use, specify another port:

```powershell
$env:PORT=3001; pnpm dev
```

### 3. Start in production mode

```powershell
pnpm start
```

### 4. Run the test suite

```powershell
pnpm test
```

---

## Sample API & Test Output

### Shorten a URL (`POST /api/shorten`)

Request:

```bash
curl -X POST http://localhost:3000/api/shorten \
  -H "Content-Type: application/json" \
  -d '{"url": "https://nodejs.org/en", "customCode": "node-home"}'
```

Response (`201 Created`):

```json
{
  "code": "node-home",
  "originalUrl": "https://nodejs.org/en",
  "clicks": 0,
  "createdAt": "2026-12-03T13:12:00.000Z",
  "lastClickedAt": null,
  "shortUrl": "http://localhost:3000/node-home"
}
```

### List All Links (`GET /api/links`)

```json
{
  "links": [
    {
      "code": "node-home",
      "originalUrl": "https://nodejs.org/en",
      "clicks": 1,
      "createdAt": "2026-12-03T13:12:00.000Z",
      "lastClickedAt": "2026-12-03T13:12:15.000Z",
      "shortUrl": "http://localhost:3000/node-home"
    }
  ]
}
```

### Sample Test Run (`pnpm test`)

```text
TAP version 13
# Subtest: SHRINKR API & Redirects
    ok 1 - shortens a valid URL with a generated code
    ok 2 - supports custom short codes and rejects duplicates
    ok 3 - rejects invalid URLs and reserved or malformed custom codes
    ok 4 - redirects short links with 302 and increments click count
    ok 5 - returns 404 for unknown codes and deletes links cleanly
1..1
# tests 5
# suites 1
# pass 5
# fail 0
```

---

## Project Structure

```text
├── public/
│   ├── index.html          # Main UI (Hero, URL shortener, Links, How It Works, Features, Use Cases, FAQ)
│   ├── styles.css          # White-theme styling and animations
│   ├── app.js              # Form validation, API calls, and UI interactions
│   ├── truchet-weave.js    # Interactive TruchetWeave hero canvas
│   ├── stroke-text.js      # GSAP-powered SVG StrokeText hero animation
│   ├── dot-logo-footer.js  # Animated halftone dot-matrix logo footer
│   └── logo.png            # SHRINKR. brand mark
├── src/
│   ├── server.js           # Express app, static hosting, and /:code redirect handler
│   ├── routes/links.js     # /api/shorten, /api/links, and DELETE /api/links/:code
│   ├── store.js            # Atomic JSON persistence layer (LinkStore)
│   └── utils.js            # URL validation, custom code validation, Base62 generator
├── tests/
│   └── api.test.js         # Integration tests for API routes and redirects
└── package.json
```
