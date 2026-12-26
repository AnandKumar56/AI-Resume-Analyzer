const WEBHOOK_URL = window.APP_CONFIG?.WEBHOOK_URL;
const REQUEST_TIMEOUT_MS = 60000;

const form = document.getElementById("analyzerForm");
const button = document.getElementById("analyzeBtn");
const statusText = document.getElementById("status");
const resultSection = document.getElementById("result");
const summaryEl = document.getElementById("summary");

function renderMarkdownBlock(element, content) {
    const text = typeof content === "string" ? content : String(content ?? "");
    element.classList.remove("plain-text");

    if (window.marked && window.DOMPurify) {
        const rawHtml = window.marked.parse(text, {
            breaks: true,
            gfm: true
        });
        element.innerHTML = window.DOMPurify.sanitize(rawHtml);
    } else {
        element.classList.add("plain-text");
        element.textContent = text;
    }
}

function renderInlineMarkdown(element, content) {
    const text = typeof content === "string" ? content : String(content ?? "");

    if (window.marked && window.DOMPurify && typeof window.marked.parseInline === "function") {
        const rawHtml = window.marked.parseInline(text, { gfm: true });
        element.innerHTML = window.DOMPurify.sanitize(rawHtml);
    } else {
        element.textContent = text;
    }
}

function renderList(id, items, tagClass = "") {
    const container = document.getElementById(id);
    container.replaceChildren();

    const values = Array.isArray(items) ? items : [];

    if (values.length === 0) {
        const empty = document.createElement(tagClass ? "span" : "li");
        empty.textContent = "None identified";
        container.appendChild(empty);
        return;
    }

    values.forEach((item) => {
        const element = document.createElement(tagClass ? "span" : "li");

        if (tagClass) {
            element.textContent = String(item ?? "");
            element.className = `tag ${tagClass}`;
        } else {
            renderInlineMarkdown(element, item);
        }

        container.appendChild(element);
    });
}

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    statusText.classList.remove("error");

    if (!WEBHOOK_URL) {
        statusText.classList.add("error");
        statusText.textContent =
            "Configuration error: WEBHOOK_URL is missing. Run `npm run build` locally or set WEBHOOK_URL in Vercel.";
        return;
    }

    const resume = document.getElementById("resume").value.trim();
    const jobDescription = document.getElementById("jobDescription").value.trim();

    if (!resume || !jobDescription) {
        statusText.classList.add("error");
        statusText.textContent = "Please enter both your resume content and the job description.";
        return;
    }

    button.disabled = true;
    button.textContent = "Analyzing...";
    statusText.textContent = "Analyzing your resume against the job description...";
    resultSection.hidden = true;
    summaryEl.textContent = "";

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(WEBHOOK_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                resume,
                jobDescription
            }),
            signal: controller.signal
        });

        const responseText = await response.text();
        let data;

        try {
            data = JSON.parse(responseText);
        } catch {
            if (!response.ok) {
                throw new Error(`Webhook returned HTTP ${response.status}.`);
            }
            throw new Error("Invalid JSON response received from the webhook.");
        }

        if (!response.ok) {
            throw new Error(data.message || `Webhook request failed (HTTP ${response.status}).`);
        }

        if (!data.success) {
            throw new Error(data.message || "Analysis failed.");
        }

        const score = Math.max(0, Math.min(100, Number(data.matchScore) || 0));

        document.getElementById("score").textContent = `${score}%`;
        document.getElementById("progressFill").style.width = `${score}%`;

        renderList("matchingSkills", data.matchingSkills, "match");
        renderList("missingSkills", data.missingSkills, "missing");
        renderList("strengths", data.strengths);
        renderList("improvements", data.improvements);
        renderMarkdownBlock(summaryEl, data.summary || "No summary provided.");

        resultSection.hidden = false;
        statusText.textContent = "Analysis completed.";
    } catch (error) {
        console.error(error);
        statusText.classList.add("error");
        if (error.name === "AbortError") {
            statusText.textContent =
                "Request timed out after 60 seconds. Please verify the n8n workflow is responsive and try again.";
        } else {
            statusText.textContent =
                error.message || "Unable to analyze the resume. Check the webhook and try again.";
        }
    } finally {
        clearTimeout(timeoutId);
        button.disabled = false;
        button.textContent = "Analyze Resume";
    }
});
