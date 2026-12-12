const defaults = {
    appBaseUrl: "http://127.0.0.1:4173",
    sessionCookieName: "knowdefend_session",
    sessionTtlHours: 24,
    oidcStateCookieName: "knowdefend_oidc_state",
    oidcStateTtlMinutes: 10,
    contactThrottleSeconds: 60,
    cosmosDatabase: "knowdefend",
    usersContainer: "users",
    authContainer: "auth",
    leadsContainer: "leads",
    documentsContainer: "documents",
    blobPrivateContainer: "private-docs",
};

function required(name) {
    const value = process.env[name];

    if (!value) {
        throw new Error(`Missing required environment variable: ${name}`);
    }

    return value;
}

function readConfig() {
    return {
        appBaseUrl: process.env.APP_BASE_URL || defaults.appBaseUrl,
        resendApiKey: required("RESEND_API_KEY"),
        resendFromEmail: required("RESEND_FROM_EMAIL"),
        contactToEmail: required("CONTACT_TO_EMAIL"),
        cosmosEndpoint: required("COSMOS_DB_ENDPOINT"),
        cosmosKey: required("COSMOS_DB_KEY"),
        cosmosDatabase: process.env.COSMOS_DB_DATABASE || defaults.cosmosDatabase,
        usersContainer: process.env.COSMOS_DB_CONTAINER_USERS || defaults.usersContainer,
        authContainer: process.env.COSMOS_DB_CONTAINER_AUTH || defaults.authContainer,
        leadsContainer: process.env.COSMOS_DB_CONTAINER_LEADS || defaults.leadsContainer,
        documentsContainer: process.env.COSMOS_DB_CONTAINER_DOCUMENTS || defaults.documentsContainer,
        blobStorageConnectionString: process.env.BLOB_STORAGE_CONNECTION_STRING || process.env.AzureWebJobsStorage || "",
        blobPrivateContainer: process.env.BLOB_CONTAINER_PRIVATE_DOCS || defaults.blobPrivateContainer,
        sessionCookieName: process.env.SESSION_COOKIE_NAME || defaults.sessionCookieName,
        sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || defaults.sessionTtlHours),
        contactThrottleSeconds: Number(process.env.CONTACT_THROTTLE_SECONDS || defaults.contactThrottleSeconds),
    };
}

function readOidcConfig() {
    return {
        appBaseUrl: process.env.APP_BASE_URL || defaults.appBaseUrl,
        entraTenantId: required("ENTRA_TENANT_ID"),
        entraPortalClientId: required("ENTRA_PORTAL_CLIENT_ID"),
        entraPortalClientSecret: required("ENTRA_PORTAL_CLIENT_SECRET"),
        oidcStateCookieName: process.env.OIDC_STATE_COOKIE_NAME || defaults.oidcStateCookieName,
        oidcStateTtlMinutes: Number(process.env.OIDC_STATE_TTL_MINUTES || defaults.oidcStateTtlMinutes),
        sessionCookieName: process.env.SESSION_COOKIE_NAME || defaults.sessionCookieName,
        sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || defaults.sessionTtlHours),
    };
}

function readSessionConfig() {
    return {
        sessionCookieName: process.env.SESSION_COOKIE_NAME || defaults.sessionCookieName,
        sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || defaults.sessionTtlHours),
    };
}

module.exports = {
    readConfig,
    readOidcConfig,
    readSessionConfig,
};
