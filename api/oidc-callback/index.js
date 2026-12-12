const crypto = require("crypto");
const { getContainers } = require("../shared/cosmos");
const { redirect, json, getCookies, createCookie } = require("../shared/http");
const { normalizeEmail, createId, createToken, hashToken, addHours } = require("../shared/auth");
const { validateEmail } = require("../shared/validation");
const { readOidcConfig } = require("../shared/config");
const { callbackUrl, getOidcClient } = require("../shared/oidc");
const { secureHeaders } = require("../shared/security");
const { logInfo, logWarn, logError } = require("../shared/telemetry");

function safeEqual(left, right) {
    const leftBuffer = Buffer.from(String(left || ""));
    const rightBuffer = Buffer.from(String(right || ""));

    return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function portalUrl(config, status) {
    const url = new URL("/portal/", config.appBaseUrl);
    url.searchParams.set("auth", status);
    return url.toString();
}

function stateCookie(config, maxAge = 0) {
    return createCookie(config.oidcStateCookieName, "", {
        maxAge,
        path: "/api/oidc-callback",
    });
}

async function readUser(users, email) {
    try {
        const { resource } = await users.item(`user_${email}`, "user").read();
        return resource || null;
    } catch (error) {
        if (error.code === 404) {
            return null;
        }
        throw error;
    }
}

function claimEmail(claims) {
    return normalizeEmail(claims.preferred_username || claims.email || claims.upn);
}

function claimName(claims) {
    const name = String(claims.name || "").replace(/\s+/g, " ").trim();
    return name.length <= 120 ? name : name.slice(0, 120);
}

module.exports = async function oidcCallback(context, req) {
    let clearCookie;

    try {
        const config = readOidcConfig();
        clearCookie = stateCookie(config);
        const state = String(req.query?.state || "");
        const cookies = getCookies(req);

        if (!/^[A-Za-z0-9_-]{20,200}$/.test(state) || !safeEqual(state, cookies[config.oidcStateCookieName])) {
            logWarn(context, "auth.oidc_state_mismatch", {});
            return redirect(context, portalUrl(config, "invalid"), [clearCookie]);
        }

        const { auth, users } = await getContainers();
        const stateHash = hashToken(state);
        let oidcState;

        try {
            const { resource } = await auth.item(`oidc_${stateHash}`, "oidc_state").read();
            oidcState = resource;
        } catch (error) {
            if (error.code !== 404) {
                throw error;
            }
        }

        if (!oidcState || new Date(oidcState.expiresAt).getTime() < Date.now()) {
            logWarn(context, "auth.oidc_state_invalid", {});
            return redirect(context, portalUrl(config, "expired"), [clearCookie]);
        }

        await auth.item(oidcState.id, oidcState.type).delete();

        if (req.query?.error) {
            logWarn(context, "auth.oidc_cancelled", {
                error: String(req.query.error).slice(0, 80),
            });
            return redirect(context, portalUrl(config, "cancelled"), [clearCookie]);
        }

        const code = String(req.query?.code || "");
        if (!code) {
            return redirect(context, portalUrl(config, "invalid"), [clearCookie]);
        }

        const client = await getOidcClient(config);
        const tokenSet = await client.callback(callbackUrl(config), {
            code,
            state,
        }, {
            state,
            nonce: oidcState.nonce,
            code_verifier: oidcState.codeVerifier,
        });
        const claims = tokenSet.claims();

        if (!safeEqual(claims.tid, config.entraTenantId)) {
            logWarn(context, "auth.oidc_wrong_tenant", {
                tenantId: String(claims.tid || ""),
            });
            return redirect(context, portalUrl(config, "unauthorized"), [clearCookie]);
        }

        const emailValidation = validateEmail(claimEmail(claims));
        if (!emailValidation.ok || !claims.oid) {
            logWarn(context, "auth.oidc_missing_identity", {});
            return redirect(context, portalUrl(config, "invalid"), [clearCookie]);
        }

        const email = emailValidation.value;
        const now = new Date();
        const existing = await readUser(users, email);

        if (existing?.entraObjectId && !safeEqual(existing.entraObjectId, claims.oid)) {
            logWarn(context, "auth.oidc_identity_mismatch", { email });
            return redirect(context, portalUrl(config, "unauthorized"), [clearCookie]);
        }

        const status = existing?.status || (existing?.approved === true ? "approved" : "pending");
        const user = {
            ...existing,
            id: `user_${email}`,
            type: "user",
            email,
            name: claimName(claims) || existing?.name || "",
            company: existing?.company || "",
            status,
            entraObjectId: String(claims.oid),
            entraTenantId: String(claims.tid),
            requestedAt: existing?.requestedAt || now.toISOString(),
            createdAt: existing?.createdAt || now.toISOString(),
            updatedAt: now.toISOString(),
            lastLoginRequestAt: now.toISOString(),
        };
        await users.items.upsert(user);

        if (status !== "approved") {
            logWarn(context, "auth.oidc_access_not_approved", { email, status });
            return redirect(context, portalUrl(config, status === "disabled" ? "disabled" : "pending"), [clearCookie]);
        }

        const sessionToken = createToken();
        const expiresAt = addHours(now, config.sessionTtlHours);
        await auth.items.upsert({
            id: createId("session"),
            type: "session",
            email,
            entraObjectId: String(claims.oid),
            tokenHash: hashToken(sessionToken),
            expiresAt: expiresAt.toISOString(),
            ttl: config.sessionTtlHours * 60 * 60,
            createdAt: now.toISOString(),
        });

        const sessionCookie = createCookie(config.sessionCookieName, sessionToken, {
            maxAge: config.sessionTtlHours * 60 * 60,
        });

        logInfo(context, "auth.oidc_session_created", { email });
        return redirect(context, portalUrl(config, "success"), [clearCookie, sessionCookie]);
    } catch (error) {
        logError(context, "auth.oidc_callback_error", error);
        return json(context, 500, { error: "Unable to complete sign-in." }, {
            ...secureHeaders(),
            ...(clearCookie ? { "Set-Cookie": clearCookie } : {}),
        });
    }
};

module.exports.safeEqual = safeEqual;
module.exports.claimEmail = claimEmail;
