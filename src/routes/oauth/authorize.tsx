/**
 * BUG-493: public OAuth consent route. Deliberately outside _authenticated so
 * the system browser can open it without a session; the page itself reads the
 * JWT from localStorage and redirects to sign-in when absent.
 */
import {createFileRoute} from '@tanstack/react-router';
import Consent from '@/pages/oauth/Consent';

export const Route = createFileRoute('/oauth/authorize')({
    component: Consent,
});
