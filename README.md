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

## Deployment

- **Frontend (Vercel):** Automatically built and deployed from the `main` branch using `vercel.json` (`buildCommand: "node scripts/build-config.mjs"`, `outputDirectory: "frontend"`). During build, `scripts/build-config.mjs` reads `WEBHOOK_URL` from Vercel Environment Variables and generates `frontend/config.js` without exposing secrets in Git.
  - **Production URL:** [https://ai-resume-analyzer-puce-theta.vercel.app](https://ai-resume-analyzer-puce-theta.vercel.app)
- **Backend (n8n):** Hosted on a published n8n instance exposing the `POST /webhook/resume-analyzer` endpoint with CORS enabled (`allowedOrigins: "*"`), backed by Google Gemini (primary), NVIDIA Nemotron (fallback), and Google Sheets logging.

---

## Run Locally / Self-Host

### 1. Run Frontend Locally

**Prerequisites:** Node.js `>= 18` and Python 3 (for `npm run dev`).

```bash
git clone https://github.com/AnandKumar56/AI-Resume-Analyzer.git
cd AI-Resume-Analyzer
cp .env.example .env
# Edit .env and set WEBHOOK_URL to your published n8n webhook URL
npm run dev
```

Open `http://localhost:5173`. (To only generate `frontend/config.js`, run `npm run build`.)

### 2. Import the n8n Workflow & Enable CORS

1. Import `workflow/ai-resume-analyzer.json` into your n8n instance.
2. Reconnect credentials for **Google Gemini Chat Model**, **NVIDIA Nemotron Chat Model**, and **Append or update row in sheet** (select a Google Sheet with columns `analysis_id`, `match_score`, `matching_skills`, `missing_skills`, `summary`).
3. In the **Webhook** node, confirm `HTTP Method: POST`, `Path: resume-analyzer`, `Respond: Using 'Respond to Webhook' Node`, and **Options → Allowed Origins (CORS)** is set to `*` (or your frontend origin).
4. **Publish / Activate** the workflow so the production webhook URL is live.

### 3. Deploy a Fork to Vercel

1. Fork this repository and import it in [Vercel](https://vercel.com/new) with **Framework Preset** set to **Other** (`vercel.json` handles build and output settings).
2. Under **Environment Variables**, add `WEBHOOK_URL` set to your published n8n webhook URL, and click **Add** (and **Save** if updating Project Settings) so the variable is persisted.
3. Click **Deploy**.
