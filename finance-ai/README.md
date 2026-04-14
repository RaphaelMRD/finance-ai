# Finance AI — Deployment Guide

A personal finance app with AI-powered receipt and bank statement scanning.
No database, no build step — paste your API key and deploy.

---

## Project Structure

```
finance-ai/
│
├── public/
│   └── index.html          ← The entire frontend (HTML + CSS + JS)
│
├── netlify/
│   └── functions/
│       └── analyze.js      ← Serverless backend (calls OpenAI safely)
│
├── netlify.toml            ← Netlify configuration
├── .gitignore
└── README.md
```

---

## Step-by-Step Deployment

### STEP 1 — Get an OpenAI API Key

1. Go to https://platform.openai.com/api-keys
2. Click **"Create new secret key"**
3. Copy the key (starts with `sk-...`)
4. Keep it safe — you'll need it in Step 4

> **Cost estimate**: GPT-4o Vision costs ~$0.005–$0.02 per image analysis.
> A typical receipt takes about 500 tokens input + 200 tokens output.

---

### STEP 2 — Put your project on GitHub

You need a GitHub account (free). If you don't have one: https://github.com

**Option A: GitHub Desktop (easiest for beginners)**
1. Download GitHub Desktop: https://desktop.github.com
2. Click "File → New Repository"
3. Name it `finance-ai`, choose the folder where you saved these files
4. Click "Publish repository" (keep it private)

**Option B: Command line**
```bash
cd /path/to/finance-ai
git init
git add .
git commit -m "Initial commit"
# Create a repo on github.com first, then:
git remote add origin https://github.com/YOUR_USERNAME/finance-ai.git
git push -u origin main
```

---

### STEP 3 — Deploy to Netlify

1. Go to https://netlify.com and sign up (free)
2. Click **"Add new site"** → **"Import an existing project"**
3. Choose **GitHub** and authorize Netlify
4. Select your `finance-ai` repository
5. Build settings (leave as-is, netlify.toml handles everything):
   - Build command: *(leave blank)*
   - Publish directory: `public`
6. Click **"Deploy site"**

Netlify will give you a URL like `https://jolly-babbage-abc123.netlify.app`

---

### STEP 4 — Add Your OpenAI API Key (IMPORTANT)

The API key must NEVER go in the frontend code.
Netlify stores it securely on the server.

1. In Netlify dashboard, go to your site
2. Click **"Site configuration"** (left sidebar)
3. Click **"Environment variables"**
4. Click **"Add a variable"**
5. Set:
   - Key: `OPENAI_API_KEY`
   - Value: `sk-your-key-here`
6. Click **"Save"**
7. Go to **"Deploys"** → Click **"Trigger deploy"** → **"Deploy site"**
   *(The new deploy picks up the env variable)*

---

### STEP 5 — Test It

1. Open your Netlify URL
2. Click the upload zone or drag a receipt image
3. Click **"Analyze with AI"**
4. Review the extracted transactions
5. Click **"Import All"**

---

## Running Locally (Optional)

To test on your computer before deploying:

1. Install Node.js: https://nodejs.org (choose LTS version)
2. Install Netlify CLI:
```bash
npm install -g netlify-cli
```
3. Create a `.env` file in the project root:
```
OPENAI_API_KEY=sk-your-key-here
```
4. Run:
```bash
cd finance-ai
netlify dev
```
5. Open http://localhost:8888

---

## How the AI Works

```
User uploads image
        ↓
Frontend reads image → converts to base64
        ↓
POST /api/analyze  (goes to netlify/functions/analyze.js)
        ↓
Backend adds OpenAI API key (from environment) → calls GPT-4o Vision
        ↓
GPT-4o analyzes the image → returns JSON with transactions
        ↓
Backend validates + detects recurring charges → sends back to frontend
        ↓
User reviews, edits, and confirms → transactions saved to localStorage
```

---

## Troubleshooting

| Problem | Solution |
|---|---|
| "OpenAI API key not configured" | Check Step 4 — make sure you redeployed after adding the key |
| "No transactions found" | Try a clearer image; avoid very small text or blurry photos |
| "Network error" | Check browser console (F12); verify the function deployed correctly |
| Blank page | Open browser console (F12) for JS errors |
| Function not found | Verify `netlify.toml` is in the root, not inside `public/` |

---

## What's Stored Where

- **Your financial data**: localStorage in your browser only. Nothing is sent to any server.
- **Uploaded images**: Sent to OpenAI for processing, then discarded. Not stored by this app.
- **API key**: Stored only in Netlify environment variables. Never in the code.
