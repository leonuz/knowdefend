const { getContainers } = require("../shared/cosmos");
const { redirect, json, createCookie } = require("../shared/http");
const { createId, hashToken, addMinutes } = require("../shared/auth");
const { readOidcConfig } = require("../shared/config");
const { callbackUrl, getOidcClient, createOidcValues } = require("../shared/oidc");
const { secureHeaders } = require("../shared/security");
const { logInfo, logError } = require("../shared/telemetry");

module.exports = async function oidcLogin(context) {
    try {
        const config = readOidcConfig();
        const { auth } = await getContainers();
        const client = await getOidcClient(config);
        const values = createOidcValues();
        const now = new Date();
        const stateHash = hashToken(values.state);

        await auth.items.upsert({
            id: `oidc_${stateHash}`,
            type: "oidc_state",
            nonce: values.nonce,
            codeVerifier: values.codeVerifier,
            expiresAt: addMinutes(now, config.oidcStateTtlMinutes).toISOString(),
            ttl: config.oidcStateTtlMinutes * 60,
            createdAt: now.toISOString(),
            correlationId: createId("signin"),
        });

        const authorizationUrl = client.authorizationUrl({
            scope: "openid profile email",
            response_type: "code",
            redirect_uri: callbackUrl(config),
            state: values.state,
            nonce: values.nonce,
            code_challenge: values.codeChallenge,
            code_challenge_method: "S256",
            prompt: "select_account",
        });
        const stateCookie = createCookie(config.oidcStateCookieName, values.state, {
            maxAge: config.oidcStateTtlMinutes * 60,
            path: "/api/oidc-callback",
        });

        logInfo(context, "auth.oidc_started", {});
        return redirect(context, authorizationUrl, [stateCookie]);
    } catch (error) {
        logError(context, "auth.oidc_start_error", error);
        return json(context, 500, { error: "Unable to start sign-in." }, secureHeaders());
    }
};
