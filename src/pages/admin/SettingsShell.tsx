/**
 * BUG-502: shared settings domain page shell (breadcrumb + 30px h1 header +
 * 9-item TAB bar). Single source of truth for settings navigation across
 * /admin/settings and /admin/settings/oauth. Preserves BUG-499/500 URL and
 * sidebar invariants.
 */
import type {ReactNode} from 'react';
import {useTranslation} from 'react-i18next';
import {Link, useLocation} from '@tanstack/react-router';
import {
    Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbLink,
    BreadcrumbPage, BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';

export interface SettingsTab {
    id: string;
    labelKey: string;
    /** In-page tabs omit path; route-backed tabs carry their direct URL. */
    path?: string;
}

export const SETTINGS_TABS: SettingsTab[] = [
    {id: 'general', labelKey: 'settings.tabs.general'},
    {id: 'storage', labelKey: 'settings.tabs.storage'},
    {id: 'media', labelKey: 'settings.tabs.media'},
    {id: 'email', labelKey: 'settings.tabs.email'},
    {id: 'security', labelKey: 'settings.tabs.security'},
    {id: 'modules', labelKey: 'settings.tabs.modules'},
    {id: 'features', labelKey: 'settings.tabs.features'},
    {id: 'system', labelKey: 'settings.tabs.system'},
    {id: 'oauth', labelKey: 'admin.oauthClients', path: '/admin/settings/oauth'},
];

const IN_PAGE_TAB_IDS = new Set(SETTINGS_TABS.filter(tab => !tab.path).map(tab => tab.id));
export const DEFAULT_SETTINGS_TAB = 'general';

/** `?tab=` is the single source of truth for in-page settings tabs (BUG-368/502). */
export function useSettingsTab(): string {
    const location = useLocation();
    const tab = new URLSearchParams(location.searchStr || '').get('tab') || DEFAULT_SETTINGS_TAB;
    return IN_PAGE_TAB_IDS.has(tab) ? tab : DEFAULT_SETTINGS_TAB;
}

export function SettingsPageHeader({
    title,
    description,
    actions,
    currentCrumb,
}: {
    title: string;
    description?: string;
    actions?: ReactNode;
    currentCrumb?: string;
}) {
    const {t} = useTranslation();
    const settingsLabel = t('admin.breadcrumb.settings', '系统设置');
    return (
        <>
            <Breadcrumb className="mb-4">
                <BreadcrumbList>
                    <BreadcrumbItem>
                        <BreadcrumbLink asChild>
                            <Link to="/admin">{t('admin.breadcrumb.dashboard', '仪表盘')}</Link>
                        </BreadcrumbLink>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator/>
                    <BreadcrumbItem>
                        {currentCrumb ? (
                            <BreadcrumbLink asChild>
                                <Link to="/admin/settings">{settingsLabel}</Link>
                            </BreadcrumbLink>
                        ) : (
                            <BreadcrumbPage>{settingsLabel}</BreadcrumbPage>
                        )}
                    </BreadcrumbItem>
                    {currentCrumb && (
                        <>
                            <BreadcrumbSeparator/>
                            <BreadcrumbItem><BreadcrumbPage>{currentCrumb}</BreadcrumbPage></BreadcrumbItem>
                        </>
                    )}
                </BreadcrumbList>
            </Breadcrumb>
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">{title}</h1>
                    {description && <p className="text-sm text-muted-foreground mt-1">{description}</p>}
                </div>
                {actions && <div className="flex items-center gap-3">{actions}</div>}
            </div>
        </>
    );
}

const TAB_CLASS = 'px-6 py-3.5 text-sm font-medium text-muted-foreground border-b-2 border-transparent rounded-none hover:text-card-foreground hover:border-border transition-colors data-[state=active]:font-semibold data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:shadow-none';

export function SettingsTabsNav({active}: {active: string}) {
    const {t} = useTranslation();
    return (
        <div
            role="tablist"
            aria-label={t('admin.breadcrumb.settings', '系统设置')}
            className="w-full flex flex-nowrap justify-start rounded-t-xl rounded-b-none border-b bg-card p-0 h-auto"
        >
            {SETTINGS_TABS.map(tab => {
                const selected = tab.id === active;
                return (
                    <Link
                        key={tab.id}
                        to={tab.path || `/admin/settings?tab=${tab.id}`}
                        role="tab"
                        aria-selected={selected}
                        data-settings-tab={tab.id}
                        data-state={selected ? 'active' : 'inactive'}
                        className={`${TAB_CLASS} ${selected ? 'font-semibold border-primary text-primary' : ''}`}
                    >
                        {t(tab.labelKey)}
                    </Link>
                );
            })}
        </div>
    );
}
