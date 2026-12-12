const authStatus = document.querySelector(".js-auth-status");
const logoutButton = document.querySelector(".js-logout-button");
const sessionSummary = document.querySelector(".js-session-summary");
const documentList = document.querySelector(".js-document-list");
const documentStatus = document.querySelector(".js-document-status");
const refreshDocumentsButton = document.querySelector(".js-documents-refresh");

function updateStatus(message, state) {
    if (!authStatus) {
        return;
    }

    authStatus.textContent = message;
    authStatus.classList.remove("is-error", "is-success");

    if (state) {
        authStatus.classList.add(state);
    }
}

function updateDocumentStatus(message, state) {
    if (!documentStatus) {
        return;
    }

    documentStatus.textContent = message;
    documentStatus.classList.remove("is-error", "is-success");

    if (state) {
        documentStatus.classList.add(state);
    }
}

function renderDocuments(items) {
    if (!documentList) {
        return;
    }

    if (!items.length) {
        documentList.innerHTML = '<p class="document-empty">No private documents are available for this session yet.</p>';
        return;
    }

    documentList.innerHTML = items.map((item) => {
        const tags = item.tags?.length
            ? `<p class="document-tags">${item.tags.map((tag) => `<span>${tag}</span>`).join("")}</p>`
            : "";
        const summary = item.summary ? `<p>${item.summary}</p>` : "";
        const updatedAt = item.updatedAt ? `<p class="document-meta">Updated ${new Date(item.updatedAt).toLocaleDateString()}</p>` : "";

        return `
            <article class="document-card">
                <div>
                    <h4>${item.title}</h4>
                    ${summary}
                    ${updatedAt}
                    ${tags}
                </div>
                <a class="button button-primary" href="${item.downloadUrl}">Download</a>
            </article>
        `;
    }).join("");
}

function showAuthRedirectStatus() {
    const params = new URLSearchParams(window.location.search);
    const auth = params.get("auth");

    if (auth === "unauthorized") {
        updateStatus("This Microsoft account cannot access this tenant.", "is-error");
    } else if (auth === "pending") {
        updateStatus("Access requested. An administrator must approve this account before sign-in.", "is-error");
    } else if (auth === "disabled") {
        updateStatus("Portal access for this account is disabled.", "is-error");
    } else if (auth === "invalid") {
        updateStatus("The Entra sign-in response could not be validated. Start again.", "is-error");
    } else if (auth === "expired") {
        updateStatus("The sign-in attempt expired. Start again.", "is-error");
    } else if (auth === "cancelled") {
        updateStatus("Microsoft sign-in was cancelled.", "is-error");
    } else if (auth === "success") {
        updateStatus("Signed in successfully.", "is-success");
    } else if (auth === "signed_out") {
        updateStatus("Signed out.", "is-success");
    }
}

async function loadDocuments() {
    if (!documentList) {
        return;
    }

    updateDocumentStatus("Loading documents...", "");

    try {
        const response = await fetch("/api/documents");
        const result = await response.json().catch(() => ({}));

        if (response.status === 401 || !result.authenticated) {
            documentList.innerHTML = "";
            updateDocumentStatus("Sign in to view private documents.", "");
            return;
        }

        if (!response.ok) {
            throw new Error(result.error || "Unable to load documents.");
        }

        renderDocuments(Array.isArray(result.items) ? result.items : []);
        updateDocumentStatus("Private documents loaded.", "is-success");
    } catch (error) {
        documentList.innerHTML = "";
        updateDocumentStatus(error.message, "is-error");
    }
}

async function loadSession() {
    if (!sessionSummary) {
        return;
    }

    try {
        const response = await fetch("/api/me");
        const result = await response.json();

        if (!response.ok || !result.authenticated) {
            sessionSummary.textContent = "No active session. Sign in with an approved KnowDefend Microsoft Entra account.";
            if (documentList) {
                documentList.innerHTML = "";
            }
            updateDocumentStatus("Sign in to view private documents.", "");
            return;
        }

        const company = result.user.company ? ` from ${result.user.company}` : "";
        sessionSummary.textContent = `Signed in as ${result.user.email}${company}.`;
        updateStatus("Active session detected.", "is-success");
        loadDocuments();
    } catch (error) {
        sessionSummary.textContent = "Session lookup is temporarily unavailable.";
        if (documentList) {
            documentList.innerHTML = "";
        }
        updateDocumentStatus("Document access will become available once the backend is configured.", "");
    }
}

if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
        try {
            const response = await fetch("/api/logout", { method: "POST" });
            const result = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(result.error || "Unable to sign out right now.");
            }

            window.location.assign(result.logoutUrl || "/portal/?auth=signed_out");
        } catch (error) {
            updateStatus("Unable to sign out right now.", "is-error");
        }
    });
}

if (refreshDocumentsButton) {
    refreshDocumentsButton.addEventListener("click", () => {
        loadDocuments();
    });
}

loadSession();
showAuthRedirectStatus();
