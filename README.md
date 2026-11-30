# Kisan Sangwari

A bilingual farming support demo for Chhattisgarh, built with React, TanStack Start, Vite, and Cloudflare Workers.

## Run locally

1. Install Node.js 20 or newer.
2. Install dependencies:

   ```powershell
   npm install
   ```

3. Copy `.dev.vars.example` to `.dev.vars` and add the Gemini API key supplied for the hackathon:

   ```text
   GEMINI_API_KEY=your-key-here
   ```

4. Start the app:

   ```powershell
   npm run dev
   ```

The Gemini key is read only by the Cloudflare Worker and is not included in the browser bundle. Do not commit `.dev.vars`.

## Data and deployment

Bookings, marketplace listings, community posts, orders, and preferences are stored in the current browser's local storage. This is demo storage, not a shared database or account system. Uploaded images are sent to Gemini for crop analysis and are not saved by this app.

`npm run build` creates the Cloudflare Worker and client assets. Configure `GEMINI_API_KEY` as a Worker secret in the deployment environment before publishing.

## Checks

```powershell
npm run lint
npm run build
```
