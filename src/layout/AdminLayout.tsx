/*
 * Copyright (c) 2024 OrigAdmin. All rights reserved.
 */

import React, {useState, useEffect, useMemo, memo, useCallback} from 'react';
import {Outlet, Link, useRouterState} from '@tanstack/react-router';
import {
    LayoutDashboard,
    Film,
    Users,
    Settings,
    LogOut,
    FolderTree,
    Radio,
    Tags,
    MessageSquare,
    PlayCircle,
    Cpu,
    Activity,
    FileText,
    Bell,
    Shield,
    Key,
    CreditCard,
    Megaphone,
    Tv2,
    Layers,
    Layout,
    Plus,
    PanelLeft,
    Search,
    BadgeDollarSign,
    ChevronDown,
    ChevronRight,
} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {getFullUrl} from '@/lib/utils';
import {useFeatureFlags} from '@/contexts/FeatureFlagsContext';
import {useModuleConfig} from '@/hooks/useModuleConfig';
import LanguageSwitcher from '@/components/common/LanguageSwitcher';
import NotificationBadge from '@/components/common/NotificationBadge';
import UploadCenter from '@/components/common/UploadCenter';
import {useUploadState} from '@/contexts/UploadContext';
import {Input} from '@/components/ui/input';

interface NavItem {
    id: string;
    icon: React.ComponentType<{size?: number; className?: string}>;
    label: string;
    path: string;
    tabMatch?: string;
    parentId?: string;
}

interface NavSection {
    id: string;
    header?: string;
    items: NavItem[];
}

// BUG-500: collapsed section IDs persist across reloads.
const NAV_COLLAPSED_KEY = 'origstudio:admin-nav-collapsed';
const readCollapsedGroups = (): string[] => {
    if (typeof window === 'undefined') return [];
    try {
        const raw = window.localStorage.getItem(NAV_COLLAPSED_KEY);
        const parsed = JSON.parse(raw || '[]');
        return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
    } catch {
        return [];
    }
};

// ─── Sidebar (memoized — only re-renders when pathname or collapse state changes) ───

interface SidebarProps {
    collapsed: boolean;
    onToggleCollapse: () => void;
}

const AdminSidebar = memo(function AdminSidebar({collapsed, onToggleCollapse}: SidebarProps) {
    const {t} = useTranslation();
    const {data: moduleConfig} = useModuleConfig();
    const siteName = moduleConfig?.site?.site_name || '';
    const siteLogo = getFullUrl(moduleConfig?.site?.site_logo_url) || '/logo.svg';
    const pathname = useRouterState({select: (s) => s.location.pathname});
    const featureFlags = useFeatureFlags();

    const navSections: NavSection[] = useMemo(() => [
        {
            id: 'core',
            // Core video business features (always visible - primary focus)
            header: t('admin.sectionCore', '核心功能'),
            items: [
                {id: "dashboard", icon: LayoutDashboard, label: t('admin.dashboard'), path: "/admin"},
                {id: "media", icon: Film, label: t('admin.media'), path: "/admin/media"},
                {id: "transcoding-profiles", icon: Cpu, label: t('admin.transcodingProfiles', '转码预设'), path: "/admin/transcoding/profiles"},
                {id: "transcoding-status", icon: Activity, label: t('admin.transcodingStatus', '转码状态'), path: "/admin/transcoding/status"},
            ],
        },
        {
            id: 'distribution',
            header: t('admin.sectionDistribution', '分发'),
            items: [
                {id: "channels", icon: Radio, label: t('admin.channels'), path: "/admin/channels"},
                ...(featureFlags.liveRooms ? [{id: "live-rooms", icon: Tv2, label: t('admin.liveRooms', '直播间'), path: "/admin/live-rooms"}] : []),
            ],
        },
        {
            id: 'content',
            header: t('admin.sectionContent', '内容管理'),
            items: [
                ...(featureFlags.playlists ? [{id: "playlists", icon: PlayCircle, label: t('admin.playlists'), path: "/admin/playlists"}] : []),
                {id: "categories", icon: FolderTree, label: t('admin.categories'), path: "/admin/categories"},
                {id: "tags", icon: Tags, label: t('admin.tags'), path: "/admin/tags"},
                ...(featureFlags.comments ? [{id: "comments", icon: MessageSquare, label: t('admin.comments'), path: "/admin/comments"}] : []),
                ...(featureFlags.articles ? [{id: "articles", icon: FileText, label: t('admin.articles'), path: "/admin/articles"}] : []),
            ],
        },
        {
            id: 'security',
            header: t('admin.sectionSecurity', '安全与权限'),
            items: [
                ...(featureFlags.drm ? [{id: "drm", icon: Shield, label: t('admin.drm', 'DRM保护'), path: "/admin/drm"}] : []),
                ...(featureFlags.users ? [{id: "users", icon: Users, label: t('admin.users'), path: "/admin/users"}] : []),
                ...(featureFlags.permissions ? [{id: "permissions", icon: Key, label: t('admin.permissions', '权限管理'), path: "/admin/permissions"}] : []),
            ],
        },
        {
            id: 'commerce',
            header: t('admin.sectionCommerce', '商业化'),
            items: [
                ...(featureFlags.payment ? [{id: "payment", icon: CreditCard, label: t('admin.payment', '付费管理'), path: "/admin/payment"}] : []),
                ...(featureFlags.promotion ? [{id: "promotion", icon: Megaphone, label: t('admin.promotion', '推广管理'), path: "/admin/promotion"}] : []),
            ],
        },
        {
            id: 'portal',
            header: t('admin.sectionPortal', '站点与门户'),
            items: [
                {id: "portal", icon: Layout, label: t('admin.portalConfig', '门户配置'), path: "/admin/portal", tabMatch: "navigation"},
            ],
        },
        {
            id: 'system',
            header: t('admin.sectionSystem', '系统'),
            items: [
                ...(featureFlags.notifications ? [{id: "notifications", icon: Bell, label: t('admin.notifications', '通知管理'), path: "/admin/notifications"}] : []),
                // R-S3: internal style-guide is dev/staging only — hidden in production builds.
                ...(import.meta.env.DEV ? [{id: "style-guide", icon: Layers, label: t('admin.styleGuide', '组件规范'), path: "/admin/style-guide"}] : []),
                {id: "settings", icon: Settings, label: t('admin.settings'), path: "/admin/settings"},
                // BUG-493/500: OAuth 2.0 client management is a child of Settings,
                // preserving the direct URL /admin/settings/oauth.
                {id: "oauth-clients", icon: Shield, label: t('admin.oauthClients', 'OAuth 客户端'), path: "/admin/settings/oauth", parentId: "settings"},
            ],
        },
    ], [t, featureFlags]);

    // BUG-485: a group is a layout unit, so an empty group must not leave an
    // orphan header or spacing behind when every item is feature-gated off.
    const visibleNavSections = useMemo(
        () => navSections.filter(section => section.items.length > 0),
        [navSections],
    );

    // BUG-500: exact match wins over prefix match; child items only match exactly.
    // Prevents /admin/settings and /admin/settings/oauth from both highlighting.
    const activeItem = useMemo(() => {
        const sp = new URLSearchParams(window.location.search);
        const candidates = visibleNavSections.flatMap(s => s.items).filter(item => {
            if (item.path === "/admin") return pathname === "/admin";
            if (item.tabMatch) return pathname === item.path && sp.get("tab") === item.tabMatch;
            if (item.parentId) return pathname === item.path;
            return pathname === item.path || pathname.startsWith(`${item.path}/`);
        });
        return candidates.sort((a, b) => {
            const exactDelta = (pathname === b.path ? 1 : 0) - (pathname === a.path ? 1 : 0);
            if (exactDelta !== 0) return exactDelta;
            return b.path.length - a.path.length;
        })[0] ?? null;
    }, [visibleNavSections, pathname]);
    const isActive = (item: NavItem) => activeItem?.path === item.path;

    const [collapsedGroups, setCollapsedGroups] = useState<string[]>(readCollapsedGroups);
    useEffect(() => {
        try {
            window.localStorage.setItem(NAV_COLLAPSED_KEY, JSON.stringify(collapsedGroups));
        } catch {
            // ignore storage quota / private mode
        }
    }, [collapsedGroups]);

    const toggleGroup = useCallback((sectionId: string) => {
        setCollapsedGroups(prev =>
            prev.includes(sectionId) ? prev.filter(id => id !== sectionId) : [...prev, sectionId],
        );
    }, []);

    // Auto-expand the section containing the active route (or its active child).
    useEffect(() => {
        const activeSections = visibleNavSections
            .filter(section => section.items.some(item => item.path === activeItem?.path))
            .map(section => section.id);
        if (activeSections.length === 0) return;
        setCollapsedGroups(prev => {
            const next = prev.filter(id => !activeSections.includes(id));
            return next.length === prev.length ? prev : next;
        });
    }, [activeItem, visibleNavSections]);

    return (
        <aside className={`${collapsed ? 'w-20' : 'w-[240px]'} bg-sidebar flex-shrink-0 flex flex-col transition-all duration-300 border-r border-sidebar-border fixed inset-y-0 left-0 z-40`}>
            {/* Logo */}
            <div className={`flex items-center border-b border-sidebar-border flex-shrink-0 ${collapsed ? 'justify-center py-4' : 'p-4'}`}>
                <Link to="/admin" className="flex items-center gap-3">
                    <img
                        src={siteLogo}
                        alt={siteName}
                        className="h-10 w-10 flex-shrink-0"
                    />
                    {!collapsed && (
                        <div>
                            <div className="font-black text-[20px] leading-tight text-sidebar-foreground">{siteName}</div>
                            <div className="text-[10px] uppercase tracking-widest text-sidebar-foreground/50">{t('admin.enterpriseEdition')}</div>
                        </div>
                    )}
                </Link>
            </div>



            {/* Navigation */}
            <nav className="flex-1 overflow-y-auto sidebar-scrollbar py-4" data-testid="admin-sidebar-nav">
                {visibleNavSections.map(section => {
                    const expanded = collapsed || !collapsedGroups.includes(section.id);
                    return (
                        <div key={section.id} data-testid={`nav-section-${section.id}`}>
                            {section.header && !collapsed && (
                                <button
                                    type="button"
                                    data-testid={`nav-header-${section.id}`}
                                    data-expanded={expanded ? 'true' : 'false'}
                                    aria-expanded={expanded}
                                    onClick={() => toggleGroup(section.id)}
                                    className="w-full flex items-center justify-between pt-3 pb-2 px-4 text-[11px] uppercase tracking-[0.05em] font-bold text-sidebar-foreground/50 hover:text-sidebar-foreground transition-colors"
                                >
                                    <span>{section.header}</span>
                                    {expanded ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}
                                </button>
                            )}
                            {expanded && (
                                <ul className="space-y-0.5" data-testid={`nav-items-${section.id}`}>
                                    {section.items.map((item) => {
                                        const active = isActive(item);
                                        const isChild = !collapsed && !!item.parentId;
                                        return (
                                            <li key={item.path}>
                                                <Link
                                                    to={item.path}
                                                    data-testid={`nav-link-${item.id}`}
                                                    data-nav-active={active ? 'true' : 'false'}
                                                    className={`relative cursor-pointer flex items-center gap-3 w-full transition-all ${
                                                        collapsed
                                                            ? 'justify-center px-2 py-2 mx-auto'
                                                            : 'px-4 py-2'
                                                    } ${
                                                        active
                                                            ? 'bg-sidebar-accent/20 text-sidebar-accent-foreground border-l-4 border-sidebar-accent'
                                                            : 'text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/10 border-l-4 border-transparent'
                                                    }`}
                                                    title={collapsed ? item.label : undefined}
                                                >
                                                    <item.icon size={20} className="flex-shrink-0"/>
                                                    {/* BUG-500/509: hierarchy guide is decorative and must not
                                                        shift the child text axis (all rows stay at x=52). */}
                                                    {isChild && (
                                                        <span aria-hidden="true" className="absolute left-[46px] top-1/2 -translate-y-1/2 h-4 w-px bg-sidebar-border"/>
                                                    )}
                                                    {!collapsed && <span className="text-sm truncate">{item.label}</span>}
                                                </Link>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>
                    );
                })}
            </nav>

            {/* Bottom Actions: single row only (BUG-500; collapse lives in TopBar) */}
            <div
                data-testid="admin-sidebar-footer"
                className={`${collapsed ? 'p-2' : 'px-4 py-2'} border-t border-sidebar-border flex-shrink-0`}
            >
                <Link
                    to="/"
                    className={`flex items-center ${collapsed ? 'justify-center' : 'gap-3 px-2 py-1'} text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent/10 rounded-lg transition-colors`}
                >
                    <LogOut size={20}/>
                    {!collapsed && <span className="text-sm font-medium">{t('admin.exitAdmin')}</span>}
                </Link>
            </div>
        </aside>
    );
});

// ─── TopBar (memoized — only re-renders when pathname or collapse state changes) ───

interface TopBarProps {
    collapsed: boolean;
    onToggleCollapse: () => void;
}

const AdminTopBar = memo(function AdminTopBar({collapsed, onToggleCollapse}: TopBarProps) {
    const {t} = useTranslation();
    const pathname = useRouterState({select: (s) => s.location.pathname});
    // BUG-472: admin top bar shares the portal's single global upload dialog.
    // No more `navigate('/admin/media?upload=1')` + local Dialog (two sources).
    const {openDialog} = useUploadState();

    const handleNewUpload = useCallback(() => {
        openDialog();
    }, [openDialog]);

    // Derive current page label from pathname
    const currentPageLabel = useMemo(() => {
        if (pathname === '/admin') return t('admin.dashboard');
        if (pathname.startsWith('/admin/media')) return t('admin.media');
        if (pathname.startsWith('/admin/articles')) return t('admin.articles');
        if (pathname.startsWith('/admin/channels')) return t('admin.channels');
        if (pathname.startsWith('/admin/live-rooms')) return t('admin.liveRooms', '直播间');
        if (pathname.startsWith('/admin/drm')) return t('admin.drm', 'DRM保护');
        if (pathname.startsWith('/admin/users')) return t('admin.users');
        if (pathname.startsWith('/admin/permissions')) return t('admin.permissions', '权限管理');
        if (pathname.startsWith('/admin/payment')) return t('admin.payment', '付费管理');
        if (pathname.startsWith('/admin/promotion')) return t('admin.promotion', '推广管理');
        if (pathname.startsWith('/admin/portal')) return t('admin.portalConfig', '门户配置');
        if (pathname.startsWith('/admin/playlists')) return t('admin.playlists');
        if (pathname.startsWith('/admin/categories')) return t('admin.categories');
        if (pathname.startsWith('/admin/tags')) return t('admin.tags');
        if (pathname.startsWith('/admin/comments')) return t('admin.comments');
        if (pathname.startsWith('/admin/transcoding')) return t('admin.transcodingProfiles', '转码预设');
        if (pathname.startsWith('/admin/notifications')) return t('admin.notifications', '通知管理');
        if (pathname.startsWith('/admin/settings')) return t('admin.settings');
        return t('admin.dashboard');
    }, [pathname, t]);

    return (
        <header
            className="h-14 bg-background border-b border-border flex items-center justify-between px-6 fixed top-0 right-0 z-50 transition-all duration-300"
            style={{left: collapsed ? '80px' : '240px'}}
        >
            <div className="flex items-center gap-4">
                <button
                    onClick={onToggleCollapse}
                    className="h-9 w-9 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors flex-shrink-0"
                    title={collapsed ? t('nav.expand', '展开菜单') : t('nav.collapse', '收起菜单')}
                >
                    <PanelLeft size={18} className={`transition-transform ${collapsed ? 'rotate-180' : ''}`}/>
                </button>
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none"/>
                    <Input
                        className="w-64 pl-10 rounded-full bg-muted/50"
                        placeholder={t('admin.searchPlaceholder', '搜索...')}
                        type="text"
                    />
                </div>
            </div>
            <div className="flex items-center gap-4">
                <LanguageSwitcher variant="compact"/>
                <NotificationBadge/>
                <UploadCenter onNewUpload={handleNewUpload}/>
                <button className="p-2 rounded-full hover:bg-accent transition-colors text-muted-foreground">
                    <Settings size={18}/>
                </button>
                <div className="h-8 w-8 rounded-full border border-border bg-primary flex items-center justify-center text-xs font-bold text-primary-foreground">A</div>
            </div>
        </header>
    );
});

// ─── Layout shell (stable — only manages collapse state) ───

const AdminLayout = () => {
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const [isMobile, setIsMobile] = useState(false);

    useEffect(() => {
        const check = () => setIsMobile(window.innerWidth < 768);
        check();
        window.addEventListener('resize', check);
        return () => window.removeEventListener('resize', check);
    }, []);

    // BUG-375: 移动端（<768px）强制侧栏收起为图标模式（w-20），避免 240px 固定侧栏挤压内容区
    // 导致筛选框 / 标题 / 操作按钮超出视口（按钮超模）。桌面端（≥768px）维持用户折叠偏好。
    const collapsed = isMobile ? true : sidebarCollapsed;

    return (
        <div className="h-screen bg-background text-foreground flex overflow-hidden">
            <AdminSidebar
                collapsed={collapsed}
                onToggleCollapse={() => setSidebarCollapsed(c => !c)}
            />
            <div className={`${collapsed ? 'pl-20' : 'pl-[240px]'} pt-14 flex-grow flex flex-col min-w-0 transition-all duration-300`}>
                <AdminTopBar
                    collapsed={collapsed}
                    onToggleCollapse={() => setSidebarCollapsed(c => !c)}
                />
                <main className="flex-grow min-h-0 overflow-auto bg-muted/30 px-4 md:px-6">
                    <Outlet/>
                </main>
            </div>
        </div>
    );
};

export default AdminLayout;
