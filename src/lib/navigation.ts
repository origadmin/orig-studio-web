/**
 * BUG-491: single navigation gate for the whole SPA.
 *
 * Class of defect: assigning window.location.href (or .replace) to the URL of
 * the page you are already on forces a document reload. If that reload
 * re-triggers the same condition (e.g. a 401 on a public query during app
 * bootstrap), the pair becomes an infinite reload loop that freezes the tab.
 * This recurred (BUG-088 refresh loop, BUG-491 signin loop), so the state is
 * made unrepresentable at the source instead of patched at each call site:
 *
 *   1. safeNavigate(path) refuses to navigate when target === current path.
 *   2. redirectToSignin() is latched: at most one auth redirect per document,
 *      even when a burst of 401s arrives before the navigation commits.
 *
 * Every full-page navigation to an auth page must go through this module.
 * The static half of tests/acceptance/BUG-SIGNIN-LOOP/verify_no_loop.mjs
 * enforces that no raw assignment to an auth URL exists elsewhere.
 */

/** True when running in a browser document (guards SSR / pre-render). */
const hasWindow = (): boolean => typeof window !== 'undefined';

/** Normalize a URL to a comparable pathname (strip origin, query, hash, trailing slash). */
const normalizePath = (raw: string): string => {
    let path = raw;
    if (hasWindow()) {
        try {
            path = new URL(raw, window.location.origin).pathname;
        } catch {
            // Not a parseable URL — fall through to the literal string.
        }
    }
    return path.replace(/\/+$/, '') || '/';
};

/** Current document path, normalized. */
export const currentPath = (): string =>
    hasWindow() ? normalizePath(window.location.pathname) : '';

/**
 * Full-page navigation that can never target the current page.
 * Returns true when a navigation was actually issued, false when it was
 * refused (same path) or no window exists.
 */
export function safeNavigate(target: string): boolean {
    if (!hasWindow()) return false;
    const path = normalizePath(target);
    if (path === currentPath()) return false; // self-navigation is unrepresentable
    window.location.href = target;
    return true;
}

const AUTH_PAGES = ['/auth/signin', '/auth/signup'];

/** Whether the document is already on a public auth page. */
export const isAuthPage = (): boolean => AUTH_PAGES.includes(currentPath());

let authRedirectDone = false;

/**
 * Auth-error redirect: one-shot per document lifetime. A 401 burst during
 * bootstrap must produce at most one navigation; concurrent handlers that
 * arrive before the reload commits are no-ops.
 *
 * When the document is already on an auth page, clearing credentials is the
 * whole recovery — the user is already at a login entry point. Navigating to
 * another auth page adds nothing and creates a cross-page reload chain
 * (signup -> signin -> 401 -> ...) that is equally capable of looping.
 */
export function redirectToSignin(): void {
    if (authRedirectDone || isAuthPage()) return;
    // REV-B B2 (BUG-507): an OAuth authorization request must survive login.
    // Carry the full authorize URL as redirect so sign-in returns to consent.
    let target = '/auth/signin';
    if (hasWindow() && normalizePath(window.location.pathname) === '/oauth/authorize') {
        target += '?redirect=' + encodeURIComponent(window.location.pathname + window.location.search);
    }
    if (safeNavigate(target)) {
        authRedirectDone = true;
    }
}
