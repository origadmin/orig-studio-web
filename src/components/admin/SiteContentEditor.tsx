/**
 * BUG-483 / BUG-484: the single editor for portal presentation content.
 *
 * Ownership (FEATURE_DOSSIER site-presentation, BUG-483):
 *   - portal page > Navigation tab owns header nav + FOOTER nav (this component,
 *     sections=['footer']).
 *   - portal page > Site Content tab owns identity / tagline / about / legal /
 *     homepage layout (this component, all other sections).
 *   - settings page no longer writes any of these keys.
 *
 * BUG-484: no fabricated fallbacks. Load failure is an explicit error state and
 * empty settings stay empty; nothing is silently replaced with demo content.
 */
import React, {useEffect, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {useQueryClient} from '@tanstack/react-query';
import {Film, LayoutGrid, BookOpen, Loader2, Save, AlertCircle} from 'lucide-react';
import {toast} from 'sonner';
import BrandingContentTab, {type BrandingFormValues, type BrandingSection} from './BrandingContentTab';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {settingsApi, type SettingsMap} from '@/lib/api/system';

export type SiteSection = BrandingSection | 'homepage';

interface SiteContentEditorProps {
    sections: SiteSection[];
}

const EMPTY_VALUES: BrandingFormValues = {
    site_name: '',
    site_description: '',
    site_logo_url: '',
    site_favicon_url: '',
    site_tagline: '',
    site_copyright: '',
    footer_groups: '',
    footer_social: '',
    about_title: '',
    about_description: '',
    legal_terms_content: '',
    legal_privacy_content: '',
    legal_cookies_content: '',
};

const LAYOUT_OPTIONS = [
    {key: 'auto', icon: LayoutGrid, label: 'settings.modules.mixedMode', desc: 'settings.modules.mixedModeDesc'},
    {key: 'video', icon: Film, label: 'settings.modules.videoFocus', desc: 'settings.modules.videoFocusDesc'},
    {key: 'editorial', icon: BookOpen, label: 'settings.modules.editorial', desc: 'settings.modules.editorialDesc'},
] as const;

const SiteContentEditor: React.FC<SiteContentEditorProps> = ({sections}) => {
    const {t} = useTranslation();
    const queryClient = useQueryClient();
    const [values, setValues] = useState<BrandingFormValues>(EMPTY_VALUES);
    const [layout, setLayout] = useState('');
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let cancelled = false;
        settingsApi.get()
            .then(res => {
                if (cancelled) return;
                const s = res.settings ?? {};
                setValues({
                    site_name: s.site_name ?? '',
                    site_description: s.site_description ?? '',
                    site_logo_url: s.site_logo_url ?? '',
                    site_favicon_url: s.site_favicon_url ?? '',
                    site_tagline: s.site_tagline ?? '',
                    site_copyright: s.site_copyright ?? '',
                    footer_groups: s.footer_groups ?? '',
                    footer_social: s.footer_social ?? '',
                    about_title: s.about_title ?? '',
                    about_description: s.about_description ?? '',
                    legal_terms_content: s.legal_terms_content ?? '',
                    legal_privacy_content: s.legal_privacy_content ?? '',
                    legal_cookies_content: s.legal_cookies_content ?? '',
                });
                setLayout(s.homepage_layout ?? '');
                setStatus('ready');
            })
            .catch(err => {
                if (cancelled) return;
                console.error('Failed to load site content:', err);
                setStatus('error');
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const handleChange = (field: keyof BrandingFormValues, value: string) => {
        setValues(prev => ({...prev, [field]: value}));
    };

    const handleSave = async () => {
        const payload: SettingsMap = {};
        if (sections.includes('identity')) {
            payload.site_name = values.site_name;
            payload.site_description = values.site_description;
            payload.site_logo_url = values.site_logo_url;
            payload.site_favicon_url = values.site_favicon_url;
        }
        if (sections.includes('tagline')) {
            payload.site_tagline = values.site_tagline;
            payload.site_copyright = values.site_copyright;
        }
        if (sections.includes('footer')) {
            payload.footer_groups = values.footer_groups;
            payload.footer_social = values.footer_social;
        }
        if (sections.includes('about')) {
            payload.about_title = values.about_title;
            payload.about_description = values.about_description;
        }
        if (sections.includes('legal')) {
            payload.legal_terms_content = values.legal_terms_content;
            payload.legal_privacy_content = values.legal_privacy_content;
            payload.legal_cookies_content = values.legal_cookies_content;
        }
        if (sections.includes('homepage') && layout) payload.homepage_layout = layout;
        try {
            setSaving(true);
            await settingsApi.update({settings: payload});
            await queryClient.invalidateQueries({queryKey: ['portal-config']});
            toast.success(t('admin.siteContent.saved', '站点内容已保存'));
        } catch (err) {
            console.error('Failed to save site content:', err);
            toast.error(t('admin.siteContent.saveFailed', '站点内容保存失败'));
        } finally {
            setSaving(false);
        }
    };

    if (status === 'loading') {
        return (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-8" data-testid="site-content-loading">
                <Loader2 className="w-4 h-4 animate-spin"/>
                {t('common.loading', '加载中')}
            </div>
        );
    }

    if (status === 'error') {
        return (
            <Card className="border-destructive/30" data-testid="site-content-error">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-destructive">
                        <AlertCircle className="w-4 h-4"/>
                        {t('admin.siteContent.loadFailed', '站点内容加载失败')}
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-sm text-muted-foreground">
                        {t('admin.siteContent.loadFailedDesc', '无法读取配置，未显示任何替代内容。')}
                    </p>
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="space-y-6" data-testid="site-content-editor">
            <BrandingContentTab
                values={values}
                onChange={handleChange}
                sections={sections.filter((s): s is BrandingSection => s !== 'homepage')}
            />

            {sections.includes('homepage') && (
                <Card>
                    <CardHeader>
                        <CardTitle>{t('admin.siteContent.homepageLayout', '首页布局')}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            {LAYOUT_OPTIONS.map(opt => {
                                const Icon = opt.icon;
                                const active = layout === opt.key;
                                return (
                                    <div
                                        key={opt.key}
                                        role="button"
                                        tabIndex={0}
                                        data-testid={`homepage-layout-${opt.key}`}
                                        data-selected={active ? 'true' : 'false'}
                                        aria-pressed={active}
                                        className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${
                                            active ? 'border-primary bg-primary/5' : 'border-border bg-card hover:border-border'
                                        }`}
                                        onClick={() => setLayout(opt.key)}
                                        onKeyDown={e => {
                                            if (e.key === 'Enter' || e.key === ' ') setLayout(opt.key);
                                        }}
                                    >
                                        <Icon className={`w-5 h-5 mb-2 ${active ? 'text-primary' : 'text-muted-foreground'}`}/>
                                        <p className="text-sm font-semibold text-foreground">{t(opt.label, opt.label)}</p>
                                        <p className="text-[11px] text-muted-foreground mt-1">{t(opt.desc, opt.desc)}</p>
                                    </div>
                                );
                            })}
                        </div>
                        {!layout && (
                            <p className="text-xs text-muted-foreground mt-3" data-testid="homepage-layout-empty">
                                {t('admin.siteContent.notConfigured', '未配置')}
                            </p>
                        )}
                    </CardContent>
                </Card>
            )}

            <div className="flex items-center justify-end gap-3">
                <Button onClick={handleSave} disabled={saving || status !== 'ready'} data-testid="site-content-save">
                    {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2"/> : <Save className="w-4 h-4 mr-2"/>}
                    {t('admin.siteContent.save', '保存')}
                </Button>
            </div>
        </div>
    );
};

export default SiteContentEditor;
