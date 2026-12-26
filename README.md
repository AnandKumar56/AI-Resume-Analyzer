# AI Resume Analyzer

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-000000?style=for-the-badge&logo=vercel)](https://ai-resume-analyzer-puce-theta.vercel.app)

An AI-powered resume and job description analyzer that compares candidate experience against job requirements, highlights matching and missing skills, estimates a match score, and suggests targeted improvements—built with a lightweight static frontend and an **n8n** LLM workflow with automatic model fallback and Google Sheets logging.

## Live Demo

- **Frontend (Vercel):** [https://ai-resume-analyzer-puce-theta.vercel.app](https://ai-resume-analyzer-puce-theta.vercel.app)
- **Backend:** Hosted on **n8n** (`POST` webhook endpoint configured via `WEBHOOK_URL`)

---

## Tech Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES6+), `marked` + `DOMPurify` (safe Markdown rendering with plain-text fallback)
- **Workflow & Orchestration:** n8n (`Webhook`, `Basic LLM Chain`, `Code`, `Respond to Webhook`, `Google Sheets`)
- **AI Models:** Google Gemini Chat Model (primary) with NVIDIA Nemotron (`nvidia/nemotron-3-nano-omni-30b-a3b-reasoning`) fallback
- **Logging / Persistence:** Google Sheets (`appendOrUpdate` by `analysis_id`)
- **Build & Hosting:** Zero-dependency Node.js config generator (`scripts/build-config.mjs`) + Vercel static deployment

---

## Architecture & Workflow Breakdown

```mermaid
flowchart LR
    U[User Browser<br/>Frontend UI] -->|POST JSON: resume, jobDescription| W[n8n Webhook<br/>POST /resume-analyzer]
    W --> C[Basic LLM Chain<br/>Prompt + Fallback Enabled]
    G[Google Gemini<br/>Chat Model - Primary] -.->|ai_languageModel| C
    N[NVIDIA Nemotron<br/>Chat Model - Fallback] -.->|ai_languageModel| C
    C --> F[Format AI Response<br/>Code Node: Parse, Validate & analysisId]
    F --> R[Respond to Webhook<br/>JSON Response]
    F --> S[Google Sheets<br/>Append or Update Row]
    R --> S
    R -->|200 OK JSON| U
```

### Step-by-Step n8n Workflow

1. **Webhook (`POST /resume-analyzer`)**: Receives `{ resume, jobDescription }` in the JSON body (`responseMode: "responseNode"`, CORS `allowedOrigins: "*"`).
2. **Basic LLM Chain (`needsFallback: true`)**: Evaluates the resume against the job description using a structured prompt that enforces grounded skill extraction and strict JSON output.
   - **Primary Model:** Google Gemini Chat Model
   - **Fallback Model:** NVIDIA Nemotron (`nvidia/nemotron-3-nano-omni-30b-a3b-reasoning`)
3. **Format AI Response (Code Node)**:
   - Strips optional markdown fences and parses the model JSON output.
   - Validates `matchScore` (`0`–`100`), string arrays (`matchingSkills`, `missingSkills`, `strengths`, `improvements`), and `summary`.
   - Generates a sequential zero-padded `analysisId` (`001`, `002`, ...) using workflow static data.
4. **Respond to Webhook**: Returns the validated JSON payload directly to the frontend.
5. **Append or update row in sheet (Google Sheets)**: Persists `analysis_id`, `match_score`, `matching_skills`, `missing_skills`, and `summary` into `Sheet1` using `appendOrUpdate` matched on `analysis_id`.

---

## Screenshots

### Frontend — Input Form
![AI Resume Analyzer Home](docs/screenshots/frontend-home.png)

### Frontend — Analysis Result
![AI Resume Analyzer Result](docs/screenshots/frontend-result.png)

### n8n Workflow
![n8n AI Resume Analyzer Workflow](docs/screenshots/n8n-workflow.png)

---

## Project Structure

```text
.
├── .env.example                    # Safe environment variable template
├── .gitignore                      # Ignores .env, frontend/config.js, .vercel/, etc.
├── README.md                       # Project documentation
├── package.json                    # Build & local dev server scripts
├── vercel.json                     # Vercel buildCommand & outputDirectory
├── docs/
│   └── screenshots/
│       ├── frontend-home.png       # Frontend form screenshot
│       ├── frontend-result.png     # Live end-to-end result screenshot
│       └── n8n-workflow.png        # n8n canvas screenshot
├── frontend/
│   ├── config.example.js           # Example runtime config file
│   ├── index.html                  # App markup, inline SVG favicon, marked + DOMPurify
│   ├── script.js                   # Form handling, 60s AbortController timeout, rendering
│   └── style.css                   # Responsive UI & Markdown typography styles
├── scripts/
│   └── build-config.mjs            # Generates frontend/config.js from process.env or .env
└── workflow/
    └── ai-resume-analyzer.json     # Sanitized n8n workflow export (placeholders only)
```

---

## API Contract

### Request (`POST <WEBHOOK_URL>`)

```json
{
  "resume": "Anand Kumar — Backend & AI Engineer...",
  "jobDescription": "Role: Backend & AI Automation Engineer..."
}
```

### Success Response (`200 OK`)

```json
{
  "success": true,
  "analysisId": "001",
  "matchScore": 80,
  "matchingSkills": ["Python", "FastAPI", "PostgreSQL", "Docker"],
  "missingSkills": ["AWS (EC2, RDS, S3)", "Kubernetes"],
  "strengths": [
    "Exceeds minimum years of experience requirement",
    "Direct experience with AI automation and LLM workflows"
  ],
  "improvements": [
    "Highlight or gain hands-on experience with AWS cloud services mentioned in the JD"
  ],
  "summary": "The candidate is a strong technical match for the backend and AI automation requirements..."
}
```

### Error Response

```json
{
  "success": false,
  "analysisId": "001",
  "message": "Unable to analyze the resume. Please retry."
}
```

---

## Local Setup

### Prerequisites
- **Node.js** `>= 18`
- **Python 3** (used by `npm run dev` to serve `frontend/` locally)
- An active **n8n** instance with the workflow imported and published

### Steps

```bash
# 1. Clone the repository
git clone https://github.com/AnandKumar56/AI-Resume-Analyzer.git
cd AI-Resume-Analyzer

# 2. Configure environment variables
cp .env.example .env
# Edit .env and set WEBHOOK_URL to your published n8n webhook URL

# 3. Generate frontend/config.js and start the local server
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## n8n Import & CORS Setup

1. Open your n8n dashboard and import `workflow/ai-resume-analyzer.json`.
2. Reconnect your credentials in the workflow nodes:
   - **Google Gemini Chat Model** (`googlePalmApi`)
   - **NVIDIA Nemotron Chat Model** (`nvidiaApi`)
   - **Append or update row in sheet** (`googleSheetsOAuth2Api`) and select your Google Sheet (`analysis_id`, `match_score`, `matching_skills`, `missing_skills`, `summary` columns).
3. In the **Webhook** node, verify:
   - **HTTP Method:** `POST`
   - **Path:** `resume-analyzer`
   - **Respond:** `Using 'Respond to Webhook' Node`
   - **Options → Allowed Origins (CORS):** `*` (or your Vercel domain for stricter production access).
4. **Publish / Activate** the workflow so the production webhook URL is live (not `/webhook-test/`).

---

## Deploying Frontend to Vercel

This repository includes `vercel.json` and `scripts/build-config.mjs` so Vercel injects `WEBHOOK_URL` at build time without committing secrets:

1. Import `AnandKumar56/AI-Resume-Analyzer` in [Vercel](https://vercel.com/new).
2. Leave **Framework Preset** as **Other** (`vercel.json` sets `buildCommand: "node scripts/build-config.mjs"` and `outputDirectory: "frontend"`).
3. Expand **Environment Variables**, add:
   - **Key:** `WEBHOOK_URL`
   - **Value:** `https://your-n8n-domain/webhook/resume-analyzer`
   - **Important:** Click **Add** (and **Save** if editing existing Project Settings) so the variable is persisted before deploying.
4. Click **Deploy**.
