const { Issuer, generators } = require("openid-client");

let clientPromise;
let clientKey;

function callbackUrl(config) {
    return new URL("/api/oidc-callback", config.appBaseUrl).toString();
}

async function getOidcClient(config) {
    const key = `${config.entraTenantId}:${config.entraPortalClientId}:${callbackUrl(config)}`;

    if (!clientPromise || clientKey !== key) {
        clientKey = key;
        clientPromise = Issuer.discover(`https://login.microsoftonline.com/${config.entraTenantId}/v2.0`)
            .then((issuer) => new issuer.Client({
                client_id: config.entraPortalClientId,
                client_secret: config.entraPortalClientSecret,
                redirect_uris: [callbackUrl(config)],
                response_types: ["code"],
                token_endpoint_auth_method: "client_secret_post",
            }));
    }

    return clientPromise;
}

function createOidcValues() {
    const codeVerifier = generators.codeVerifier();

    return {
        state: generators.state(),
        nonce: generators.nonce(),
        codeVerifier,
        codeChallenge: generators.codeChallenge(codeVerifier),
    };
}

function logoutUrl(config) {
    const url = new URL(`https://login.microsoftonline.com/${config.entraTenantId}/oauth2/v2.0/logout`);
    url.searchParams.set("post_logout_redirect_uri", new URL("/portal/", config.appBaseUrl).toString());
    return url.toString();
}

module.exports = {
    callbackUrl,
    getOidcClient,
    createOidcValues,
    logoutUrl,
};
