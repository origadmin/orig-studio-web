import {createRootRouteWithContext, Outlet} from '@tanstack/react-router';
import type {AuthContextValue} from '@/contexts/auth/types';
import NotFoundPage from '@/pages/NotFoundPage';
import {useBranding} from '@/hooks/useBranding';

function BrandingEffects() {
    useBranding();
    return null;
}

export interface RouterContext {
    auth: AuthContextValue;
}

export const Route = createRootRouteWithContext<RouterContext>()({
    component: () => <><BrandingEffects/><Outlet/></>,
    notFoundComponent: NotFoundPage,
});
