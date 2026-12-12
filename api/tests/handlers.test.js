const test = require("node:test");
const assert = require("node:assert/strict");

const contact = require("../contact");
const adminUsers = require("../admin-users");
const documents = require("../documents");
const { hashToken } = require("../shared/auth");

function createContext() {
    function log() {}
    log.warn = function warn() {};
    log.error = function error() {};
    return { log, res: null };
}

function createNotFoundError() {
    const error = new Error("Not found");
    error.code = 404;
    return error;
}

function createFakeContainer(seed = {}) {
    const records = new Map(Object.entries(seed));
    return {
        records,
        item(id) {
            return {
                async read() {
                    if (!records.has(id)) throw createNotFoundError();
                    return { resource: records.get(id) };
                },
                async delete() {
                    records.delete(id);
                },
            };
        },
        items: {
            async upsert(record) {
                records.set(record.id, record);
                return { resource: record };
            },
        },
    };
}

function restoreModule(path, original) {
    if (original) require.cache[path] = original;
    else delete require.cache[path];
}

function loadAdminUsersWithMocks(containers, adminToken = "admin-test-token") {
    const requestPath = require.resolve("../admin-users");
    const cosmosPath = require.resolve("../shared/cosmos");
    const originalCosmos = require.cache[cosmosPath];
    const originalRequest = require.cache[requestPath];
    const previousAdminToken = process.env.ADMIN_API_TOKEN;

    process.env.ADMIN_API_TOKEN = adminToken;
    delete require.cache[requestPath];
    require.cache[cosmosPath] = {
        id: cosmosPath,
        filename: cosmosPath,
        loaded: true,
        exports: { getContainers: async () => containers },
    };
    const handler = require("../admin-users");

    return {
        handler,
        restore() {
            delete require.cache[requestPath];
            restoreModule(cosmosPath, originalCosmos);
            restoreModule(requestPath, originalRequest);
            if (previousAdminToken === undefined) delete process.env.ADMIN_API_TOKEN;
            else process.env.ADMIN_API_TOKEN = previousAdminToken;
        },
    };
}

function loadOidcCallbackWithMocks(containers, claims) {
    const requestPath = require.resolve("../oidc-callback");
    const cosmosPath = require.resolve("../shared/cosmos");
    const configPath = require.resolve("../shared/config");
    const oidcPath = require.resolve("../shared/oidc");
    const originals = new Map([
        [requestPath, require.cache[requestPath]],
        [cosmosPath, require.cache[cosmosPath]],
        [configPath, require.cache[configPath]],
        [oidcPath, require.cache[oidcPath]],
    ]);

    delete require.cache[requestPath];
    require.cache[cosmosPath] = {
        id: cosmosPath,
        filename: cosmosPath,
        loaded: true,
        exports: { getContainers: async () => containers },
    };
    require.cache[configPath] = {
        id: configPath,
        filename: configPath,
        loaded: true,
        exports: {
            readOidcConfig: () => ({
                appBaseUrl: "https://www.knowdefend.com",
                entraTenantId: "tenant-test",
                entraPortalClientId: "client-test",
                entraPortalClientSecret: "secret-test",
                oidcStateCookieName: "knowdefend_oidc_state",
                oidcStateTtlMinutes: 10,
                sessionCookieName: "knowdefend_session",
                sessionTtlHours: 24,
            }),
        },
    };
    require.cache[oidcPath] = {
        id: oidcPath,
        filename: oidcPath,
        loaded: true,
        exports: {
            callbackUrl: () => "https://www.knowdefend.com/api/oidc-callback",
            getOidcClient: async () => ({
                callback: async () => ({ claims: () => claims }),
            }),
        },
    };
    const handler = require("../oidc-callback");

    return {
        handler,
        restore() {
            delete require.cache[requestPath];
            for (const [path, original] of originals) restoreModule(path, original);
        },
    };
}

function oidcStateContainer(state) {
    const stateHash = hashToken(state);
    return createFakeContainer({
        [`oidc_${stateHash}`]: {
            id: `oidc_${stateHash}`,
            type: "oidc_state",
            nonce: "nonce-test",
            codeVerifier: "verifier-test",
            expiresAt: "2099-01-01T00:00:00.000Z",
        },
    });
}

test("contact rejects invalid payload before external dependencies", async () => {
    const context = createContext();
    await contact(context, {
        headers: { "content-type": "application/json" },
        body: {
            name: "A",
            email: "bad-email",
            company: "KnowDefend",
            service: "assessment",
            message: "too short",
        },
    });
    assert.equal(context.res.status, 400);
    assert.match(context.res.body.error, /name|valid|between/i);
});

test("admin users rejects missing admin token before external dependencies", async () => {
    const context = createContext();
    const previousAdminToken = process.env.ADMIN_API_TOKEN;
    process.env.ADMIN_API_TOKEN = "admin-test-token";
    try {
        await adminUsers(context, { method: "GET", headers: {}, query: {} });
        assert.equal(context.res.status, 401);
    } finally {
        if (previousAdminToken === undefined) delete process.env.ADMIN_API_TOKEN;
        else process.env.ADMIN_API_TOKEN = previousAdminToken;
    }
});

test("admin users updates portal user status with valid token", async () => {
    const context = createContext();
    const users = createFakeContainer();
    const { handler, restore } = loadAdminUsersWithMocks({ users });
    try {
        await handler(context, {
            method: "PATCH",
            headers: {
                "content-type": "application/json",
                "x-admin-token": "admin-test-token",
            },
            body: {
                email: "client@example.com",
                status: "approved",
                name: "Client User",
                company: "Client Co",
            },
        });
        assert.equal(context.res.status, 200);
        assert.equal(context.res.body.user.status, "approved");
        assert.equal(users.records.get("user_client@example.com").status, "approved");
    } finally {
        restore();
    }
});

test("OIDC callback records a new tenant user as pending without creating a session", async () => {
    const context = createContext();
    const state = "oidc_state_value_1234567890";
    const users = createFakeContainer();
    const auth = oidcStateContainer(state);
    const { handler, restore } = loadOidcCallbackWithMocks({ users, auth }, {
        tid: "tenant-test",
        oid: "entra-user-1",
        preferred_username: "new.client@knowdefend.com",
        name: "New Client",
    });
    try {
        await handler(context, {
            headers: { cookie: `knowdefend_oidc_state=${state}` },
            query: { code: "authorization-code", state },
        });
        assert.equal(context.res.status, 302);
        assert.match(context.res.headers.Location, /auth=pending/);
        assert.equal(users.records.get("user_new.client@knowdefend.com").status, "pending");
        assert.equal([...auth.records.values()].filter((record) => record.type === "session").length, 0);
    } finally {
        restore();
    }
});

test("OIDC callback creates a session for an approved tenant user", async () => {
    const context = createContext();
    const state = "oidc_state_value_0987654321";
    const users = createFakeContainer({
        "user_approved@knowdefend.com": {
            id: "user_approved@knowdefend.com",
            type: "user",
            email: "approved@knowdefend.com",
            name: "Approved User",
            company: "KnowDefend",
            status: "approved",
            createdAt: "2026-01-01T00:00:00.000Z",
        },
    });
    const auth = oidcStateContainer(state);
    const { handler, restore } = loadOidcCallbackWithMocks({ users, auth }, {
        tid: "tenant-test",
        oid: "entra-user-2",
        preferred_username: "approved@knowdefend.com",
        name: "Approved User",
    });
    try {
        await handler(context, {
            headers: { cookie: `knowdefend_oidc_state=${state}` },
            query: { code: "authorization-code", state },
        });
        assert.equal(context.res.status, 302);
        assert.match(context.res.headers.Location, /auth=success/);
        assert.equal([...auth.records.values()].filter((record) => record.type === "session").length, 1);
        assert.ok(context.res.headers["Set-Cookie"].some((cookie) => cookie.startsWith("knowdefend_session=")));
    } finally {
        restore();
    }
});

test("OIDC callback rejects an identity change for an approved email", async () => {
    const context = createContext();
    const state = "oidc_state_value_identity_check";
    const users = createFakeContainer({
        "user_approved@knowdefend.com": {
            id: "user_approved@knowdefend.com",
            type: "user",
            email: "approved@knowdefend.com",
            status: "approved",
            entraObjectId: "original-entra-user",
        },
    });
    const auth = oidcStateContainer(state);
    const { handler, restore } = loadOidcCallbackWithMocks({ users, auth }, {
        tid: "tenant-test",
        oid: "replacement-entra-user",
        preferred_username: "approved@knowdefend.com",
        name: "Approved User",
    });
    try {
        await handler(context, {
            headers: { cookie: `knowdefend_oidc_state=${state}` },
            query: { code: "authorization-code", state },
        });
        assert.equal(context.res.status, 302);
        assert.match(context.res.headers.Location, /auth=unauthorized/);
        assert.equal([...auth.records.values()].filter((record) => record.type === "session").length, 0);
    } finally {
        restore();
    }
});

test("documents requires authentication", async () => {
    const context = createContext();
    await documents(context, { headers: {} });
    assert.equal(context.res.status, 401);
    assert.match(context.res.body.error, /authentication required/i);
});
