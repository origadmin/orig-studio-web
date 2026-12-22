/**
 * BUG-493: OAuth client management route (admin). Single management surface
 * under /admin/settings/oauth; the admin layout already gates on the admin role.
 */
import {createFileRoute} from '@tanstack/react-router';
import {lazy, Suspense} from 'react';
import {Spinner} from '@/components/ui/spinner';

const Page = lazy(() => import('@/pages/admin/OAuthClients'));

export const Route = createFileRoute('/_authenticated/admin/settings_/oauth')({
    component: () => (
        <Suspense fallback={<div className="flex min-h-[40vh] items-center justify-center"><Spinner/></div>}>
            <Page/>
        </Suspense>
    ),
});
