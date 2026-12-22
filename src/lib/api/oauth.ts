/**
 * BUG-493: OAuth 2.0 client API (consent + admin client management).
 * All endpoints are relative to API_PREFIX; the shared `api` client injects
 * the Bearer token from localStorage, which is exactly what /consent and
 * /clients require (authorize/token/revoke stay public on the gateway).
 */
import {api} from '../request';

export interface AuthorizeParams {
    client_id: string;
    redirect_uri: string;
    code_challenge: string;
    code_challenge_method: string;
    scope?: string;
    state?: string;
}

export interface ConsentResult {
    code: string;
    state: string;
    redirect_uri: string;
}

export interface OAuthClient {
    client_id: string;
    name: string;
    redirect_uris: string[];
    scopes: string[];
    enabled: boolean;
}

export const oauthApi = {
    /** Validate authorization request params (public endpoint). */
    authorize: (params: AuthorizeParams) =>
        api.get<AuthorizeParams & {expires_in: number}>('/oauth/authorize', params as unknown as Record<string, unknown>),

    /** Approve and issue a single-use authorization code (needs login JWT). */
    consent: (data: {
        client_id: string;
        redirect_uri: string;
        code_challenge: string;
        scope: string[];
        state?: string;
    }) => api.post<ConsentResult>('/oauth/consent', data),

    /** List registered clients (admin). */
    listClients: () => api.get<{clients: OAuthClient[]}>('/oauth/clients'),

    /** Register a client (admin). BUG-504: client_id optional, server generates hub-*. */
    registerClient: (data: Partial<OAuthClient>) =>
        api.post<OAuthClient>('/oauth/clients', data),

    /** Edit name / redirect_uris / scopes (admin, BUG-504). */
    updateClient: (clientId: string, data: Pick<OAuthClient, 'name' | 'redirect_uris' | 'scopes'>) =>
        api.put<OAuthClient>(`/oauth/clients/${encodeURIComponent(clientId)}`, data),

    /** Toggle enabled (admin, BUG-504). */
    toggleClient: (clientId: string) =>
        api.post<OAuthClient>(`/oauth/clients/${encodeURIComponent(clientId)}/toggle`),

    /** Delete a client (admin, BUG-504). */
    deleteClient: (clientId: string) =>
        api.del<{deleted: boolean}>(`/oauth/clients/${encodeURIComponent(clientId)}`),
};
