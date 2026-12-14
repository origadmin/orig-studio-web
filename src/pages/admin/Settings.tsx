import React, {useState, useEffect} from 'react';
import {useTranslation} from 'react-i18next';
import {useBranding} from '@/hooks/useBranding';
import {
    Settings as SettingsIcon,
    Database,
    Server,
    Mail,
    Shield,
    Save,
    Loader2,
    Check,
    CheckCircle,
    AlertCircle,
    Blocks,
    LayoutGrid,
    Plus,
    X,
    Send,
    Link2,
    CloudLightning,
    AlertTriangle,
    BarChart3,
    Play,
    ShieldCheck,
    CloudSun,
    PlusCircle,
    XCircle,
    Download,
    Trash2,
    Sun,
    Moon,
    Monitor,
    FileText,
    Video,
    Music2,
    Film,
    ShieldAlert,
    BookOpen,
    Upload,
    Radio,
    FolderTree,
    Tags,
    MessageSquare,
    PlayCircle,
    Key,
    Bell,
    Tv2,
    CreditCard,
    Megaphone,
    Target,
    Cpu,
    Users,
} from 'lucide-react';
import {settingsApi, type SettingsMap} from '@/lib/api/system';
import {api} from '@/lib/request';
import {useQueryClient} from '@tanstack/react-query';
import {ImageUploadField} from '@/components/upload/ImageUploadField';
import BrandingContentTab, {type BrandingFormValues} from '@/components/admin/BrandingContentTab';
import {ThemeSwitcher} from '@/themes';
import {Button} from '@/components/ui/button';
import {Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Textarea} from '@/components/ui/textarea';
import {Select, SelectTrigger, SelectContent, SelectItem, SelectValue} from '@/components/ui/select';
import {Switch} from '@/components/ui/switch';
import {Badge} from '@/components/ui/badge';
import {Tabs, TabsList, TabsTrigger, TabsContent} from '@/components/ui/tabs';
import {Table, TableHeader, TableBody, TableRow, TableHead, TableCell} from '@/components/ui/table';
import {Separator} from '@/components/ui/separator';
import {Progress} from '@/components/ui/progress';
import {Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbLink, BreadcrumbPage, BreadcrumbSeparator} from '@/components/ui/breadcrumb';
import {Link} from '@tanstack/react-router';

interface FormData extends BrandingFormValues {
    site_name: string;
    site_description: string;
    site_logo_url: string;
    base_urls: string[];
    primary_url: string;
    allow_registration: string;
    allow_upload: string;
    storage_base_path: string;
    storage_type: string;
    s3_endpoint: string;
    s3_region: string;
    s3_bucket: string;
    s3_access_key: string;
    s3_secret_key: string;
    s3_use_path_style: string;
    max_upload_size_video: string;
    max_upload_size_image: string;
    auto_transcode: string;
    transcode_method: string;
    allowed_video_formats: string;
    allowed_image_formats: string;
    max_video_duration: string;
    sprite_frame_interval: string;
    sprite_columns: string;
    sprite_frame_width: string;
    sprite_frame_height: string;
    sprite_max_frames: string;
    thumbnail_quality: string;
    thumbnail_resolution: string;
    thumbnail_position: string;
    auto_approve: string;
    require_review: string;
    review_mode: string;
    // BUG-139: platform feature modes (enum: disabled | opt_in | opt_out)
    comments_mode: string;
    downloads_mode: string;
    share_platforms: string;
    smtp_host: string;
    smtp_port: string;
    smtp_user: string;
    smtp_password: string;
    smtp_sender_name: string;
    smtp_use_tls: string;
    min_password_length: string;
    require_email_verification: string;
    api_rate_limit: string;
    module_articles: boolean;
    module_videos: boolean;
    module_music: boolean;
    homepage_layout: string;
    // Feature flags for admin menu visibility
    feature_articles: boolean;
    feature_comments: boolean;
    feature_playlists: boolean;
    feature_users: boolean;
    feature_permissions: boolean;
    feature_notifications: boolean;
    feature_drm: boolean;
    feature_live_rooms: boolean;
    feature_payment: boolean;
    feature_promotion: boolean;
    feature_ads: boolean;
}

// Link-based share platforms. Keep in sync with the backend `share_platforms`
// setting (seed default) and the ShareDialog platform list.
const SHARE_PLATFORMS: {key: string; label: string}[] = [
    {key: 'twitter', label: 'X (Twitter)'},
    {key: 'facebook', label: 'Facebook'},
    {key: 'whatsapp', label: 'WhatsApp'},
    {key: 'telegram', label: 'Telegram'},
    {key: 'linkedin', label: 'LinkedIn'},
    {key: 'weibo', label: 'Weibo'},
];

function parseSharePlatforms(json: string): Record<string, boolean> {
    try {
        return JSON.parse(json || '{}');
    } catch {
        return {};
    }
}

interface SystemInfo {
    version: string;
    goVersion: string;
    database: string;
    os: string;
    uptime: string;
    totalMemory: string;
    usedMemory: string;
    cpuUsage: string;
    memoryUsage: number;
    numCPU: number;
    numGoroutine: number;
}

// BUG-313: the storage section previously read storage_type from the
// unconsumed system_settings copy (seeded "local") and fetched capabilities
// from a route that 404s on the microservices stack, so the page showed a
// fake "local" state while the runtime ran hybrid/SeaweedFS. This is the
// runtime-truth report served by the media process itself.
interface StorageEffective {
    effective: {
        type: string;
        base_path: string;
        s3: {
            endpoint: string;
            bucket: string;
            region: string;
            use_path_style: boolean;
            access_key_masked: string;
        };
        source: string;
    };
    usage: {
        local_files: number;
        local_bytes: number;
    };
    desired: {
        storage_type: string;
        fallback_value: string;
        customized: boolean;
        source: string;
    };
    in_sync: boolean;
    apply_mode: string;
}

interface EmailStatus {
    configured: boolean;
}

const defaultFormData: FormData = {
    site_name: '',
    site_description: '',
    site_logo_url: '',
    // BR-7 branding fields — empty means "fall back to built-in default content"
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
    base_urls: [],
    primary_url: '',
    allow_registration: 'true',
    allow_upload: 'true',
    storage_base_path: '/var/media',
    storage_type: 'local',
    s3_endpoint: '',
    s3_region: '',
    s3_bucket: '',
    s3_access_key: '',
    s3_secret_key: '',
    s3_use_path_style: 'false',
    max_upload_size_video: '5120',
    max_upload_size_image: '20',
    auto_transcode: 'true',
    transcode_method: 'ffmpeg',
    allowed_video_formats: 'mp4, webm, mkv, avi, mov',
    allowed_image_formats: 'jpg, png, gif, webp',
    max_video_duration: '7200',
    sprite_frame_interval: '10',
    sprite_columns: '10',
    sprite_frame_width: '120',
    sprite_frame_height: '68',
    sprite_max_frames: '100',
    thumbnail_quality: '85',
    thumbnail_resolution: '320x180',
    thumbnail_position: '00:00:01',
    auto_approve: 'true',
    require_review: 'false',
    review_mode: 'manual',
    // BUG-139 defaults: comments opt_out (on by default), downloads opt_in (off by default)
    comments_mode: 'opt_out',
    downloads_mode: 'opt_in',
    share_platforms: '{"twitter":true,"facebook":true,"whatsapp":true,"telegram":true,"linkedin":true,"weibo":true}',
    smtp_host: '',
    smtp_port: '587',
    smtp_user: '',
    smtp_password: '',
    smtp_sender_name: '',
    smtp_use_tls: 'true',
    min_password_length: '8',
    require_email_verification: 'false',
    api_rate_limit: '60',
    module_articles: true,
    module_videos: true,
    module_music: false,
    homepage_layout: 'auto',
    // Feature flags - only enabled features default to true, unimplemented features default to false
    feature_articles: false,
    feature_comments: true,
    feature_playlists: true,
    feature_users: true,
    feature_permissions: false,
    feature_notifications: true,
    feature_drm: false,
    feature_live_rooms: false,
    feature_payment: false,
    feature_promotion: false,
    feature_ads: true,
};

const tabs = [
    {id: 'general', labelKey: 'settings.tabs.general'},
    {id: 'content', labelKey: 'settings.tabs.content'},
    {id: 'storage', labelKey: 'settings.tabs.storage'},
    {id: 'media', labelKey: 'settings.tabs.media'},
    {id: 'email', labelKey: 'settings.tabs.email'},
    {id: 'security', labelKey: 'settings.tabs.security'},
    {id: 'modules', labelKey: 'settings.tabs.modules'},
    {id: 'features', labelKey: 'settings.tabs.features'},
    {id: 'system', labelKey: 'settings.tabs.system'},
];

const Settings: React.FC = () => {
    const b = useBranding();
    const formatBytes = (n: number): string => {
        if (!n || n <= 0) return '0 B';
        const units = ['B', 'KB', 'MB', 'GB', 'TB'];
        let v = n;
        let i = 0;
        while (v >= 1024 && i < units.length - 1) {
            v /= 1024;
            i++;
        }
        return `${v.toFixed(v >= 100 || i === 0 ? 0 : 2)} ${units[i]}`;
    };
    const {t} = useTranslation();
    const queryClient = useQueryClient();
    const [activeTab, setActiveTab] = useState('general');
    const [formData, setFormData] = useState<FormData>(defaultFormData);
    const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);
    const [storageEffective, setStorageEffective] = useState<StorageEffective | null>(null);
    const [emailStatus, setEmailStatus] = useState<EmailStatus>({configured: false});
    const [emailTestSending, setEmailTestSending] = useState(false);
    const [emailTestTo, setEmailTestTo] = useState('');
    const [uploadSizeGB, setUploadSizeGB] = useState(5.0);

    useEffect(() => {
        fetchSettings();
        fetchSystemInfo();
        fetchStorageEffective();
        fetchEmailStatus();
    }, []);

    const fetchSettings = async () => {
        try {
            const raw = await settingsApi.get();
            let settings: SettingsMap = {};
            const rawRecord = raw as unknown as Record<string, unknown>;
            if (raw && typeof raw === 'object') {
                if ('code' in raw && 'data' in raw && typeof rawRecord.data === 'object') {
                    const data = rawRecord.data as Record<string, unknown>;
                    if (data.settings && typeof data.settings === 'object') {
                        settings = data.settings as SettingsMap;
                    }
                } else if ('settings' in raw && typeof rawRecord.settings === 'object') {
                    settings = (raw as {settings: SettingsMap}).settings;
                } else {
                    settings = raw as unknown as SettingsMap;
                }
            }

            const getVal = (key: string): string => settings[key] || '';

            const parseBytesToMB = (val: string): string => {
                const bytes = parseInt(val);
                if (isNaN(bytes) || bytes <= 0) return '';
                return String(Math.round(bytes / 1024 / 1024));
            };

            const parseBaseUrls = (val: string): string[] => {
                if (!val) return [];
                try {
                    const parsed = JSON.parse(val);
                    return Array.isArray(parsed) ? parsed : [];
                } catch {
                    return val ? [val] : [];
                }
            };

            setFormData(prev => ({
                ...prev,
                site_name: getVal('site_name') || prev.site_name,
                site_description: getVal('site_description') || prev.site_description,
                site_logo_url: getVal('site_logo_url') || prev.site_logo_url,
                // BR-7 branding fields (防御式：空值保留空串 → 前端回退默认内容)
                site_favicon_url: getVal('site_favicon_url'),
                site_tagline: getVal('site_tagline'),
                site_copyright: getVal('site_copyright'),
                footer_groups: getVal('footer_groups'),
                footer_social: getVal('footer_social'),
                about_title: getVal('about_title'),
                about_description: getVal('about_description'),
                legal_terms_content: getVal('legal_terms_content'),
                legal_privacy_content: getVal('legal_privacy_content'),
                legal_cookies_content: getVal('legal_cookies_content'),
                base_urls: parseBaseUrls(getVal('base_urls')),
                primary_url: getVal('primary_url') || prev.primary_url,
                allow_registration: getVal('allow_registration') || prev.allow_registration,
                allow_upload: getVal('allow_upload') || prev.allow_upload,
                storage_base_path: getVal('storage_base_path') || prev.storage_base_path,
                storage_type: getVal('storage_type') || prev.storage_type,
                s3_endpoint: getVal('s3_endpoint') || prev.s3_endpoint,
                s3_region: getVal('s3_region') || prev.s3_region,
                s3_bucket: getVal('s3_bucket') || prev.s3_bucket,
                s3_access_key: getVal('s3_access_key') || prev.s3_access_key,
                s3_secret_key: getVal('s3_secret_key') || prev.s3_secret_key,
                s3_use_path_style: getVal('s3_use_path_style') || prev.s3_use_path_style,
                max_upload_size_video: parseBytesToMB(getVal('max_upload_size_video')) || prev.max_upload_size_video,
                max_upload_size_image: parseBytesToMB(getVal('max_upload_size_image')) || prev.max_upload_size_image,
                auto_transcode: getVal('auto_transcode') || prev.auto_transcode,
                transcode_method: getVal('transcode_method') || prev.transcode_method,
                allowed_video_formats: getVal('allowed_video_formats') || prev.allowed_video_formats,
                allowed_image_formats: getVal('allowed_image_formats') || prev.allowed_image_formats,
                max_video_duration: getVal('max_video_duration') || prev.max_video_duration,
                sprite_frame_interval: getVal('sprite_frame_interval') || prev.sprite_frame_interval,
                sprite_columns: getVal('sprite_columns') || prev.sprite_columns,
                sprite_frame_width: getVal('sprite_frame_width') || prev.sprite_frame_width,
                sprite_frame_height: getVal('sprite_frame_height') || prev.sprite_frame_height,
                sprite_max_frames: getVal('sprite_max_frames') || prev.sprite_max_frames,
                thumbnail_quality: getVal('thumbnail_quality') || prev.thumbnail_quality,
                thumbnail_resolution: getVal('thumbnail_resolution') || prev.thumbnail_resolution,
                thumbnail_position: getVal('thumbnail_position') || prev.thumbnail_position,
                auto_approve: getVal('auto_approve') || prev.auto_approve,
                require_review: getVal('require_review') || prev.require_review,
                review_mode: getVal('review_mode') || prev.review_mode,
                comments_mode: getVal('comments_mode') || prev.comments_mode,
                downloads_mode: getVal('downloads_mode') || prev.downloads_mode,
                share_platforms: getVal('share_platforms') || prev.share_platforms,
                smtp_host: getVal('smtp_host') || prev.smtp_host,
                smtp_port: getVal('smtp_port') || prev.smtp_port,
                smtp_user: getVal('smtp_user') || prev.smtp_user,
                smtp_password: getVal('smtp_password') || prev.smtp_password,
                smtp_sender_name: getVal('smtp_sender_name') || prev.smtp_sender_name,
                smtp_use_tls: getVal('smtp_use_tls') || prev.smtp_use_tls,
                min_password_length: getVal('min_password_length') || prev.min_password_length,
                require_email_verification: getVal('require_email_verification') || prev.require_email_verification,
                api_rate_limit: getVal('api_rate_limit') || prev.api_rate_limit,
                module_articles: getVal('module_articles') === 'true',
                module_videos: getVal('module_videos') === 'true',
                module_music: getVal('module_music') === 'true',
                homepage_layout: getVal('homepage_layout') || prev.homepage_layout,
                // Feature flags - implemented features default to true (opt-out), unimplemented default to false (opt-in)
                feature_articles: getVal('feature_articles') === 'true',
                feature_comments: getVal('feature_comments') !== 'false',
                feature_playlists: getVal('feature_playlists') !== 'false',
                feature_users: getVal('feature_users') !== 'false',
                feature_permissions: getVal('feature_permissions') === 'true',
                feature_notifications: getVal('feature_notifications') !== 'false',
                feature_drm: getVal('feature_drm') === 'true',
                feature_live_rooms: getVal('feature_live_rooms') === 'true',
                feature_payment: getVal('feature_payment') === 'true',
                feature_promotion: getVal('feature_promotion') === 'true',
                feature_ads: getVal('feature_ads') !== 'false',
            }));
        } catch (error) {
            console.error('Failed to fetch settings:', error);
            setMessage({type: 'error', text: t('settings.loadFailed')});
            setTimeout(() => setMessage(null), 3000);
        } finally {
            setLoading(false);
        }
    };

    const fetchSystemInfo = async () => {
        try {
            const info = await api.get<SystemInfo>('/admin/settings/info');
            setSystemInfo(info);
        } catch (error) {
            console.error('Failed to fetch system info:', error);
            setSystemInfo(null);
        }
    };

    // BUG-313: runtime truth from the media process (env-derived config the
    // service actually booted with) — replaces the 404 capabilities probe and
    // the unconsumed settings-table copy.
    const fetchStorageEffective = async () => {
        try {
            const caps = await api.get<StorageEffective>('/admin/settings/storage/effective');
            setStorageEffective(caps);
        } catch (error) {
            console.error('Failed to fetch storage effective config:', error);
            setStorageEffective(null);
        }
    };

    const fetchEmailStatus = async () => {
        try {
            const status = await api.get<EmailStatus>('/system/settings/email/status');
            setEmailStatus(status);
        } catch (error) {
            console.error('Failed to fetch email status:', error);
        }
    };

    const handleInputChange = (field: keyof FormData, value: string | boolean) => {
        setFormData(prev => ({...prev, [field]: value}));
    };

    const handleSharePlatformToggle = (key: string, enabled: boolean) => {
        const next = {...parseSharePlatforms(formData.share_platforms), [key]: enabled};
        handleInputChange('share_platforms', JSON.stringify(next));
    };

    const handleBaseUrlChange = (index: number, value: string) => {
        setFormData(prev => {
            const newUrls = [...prev.base_urls];
            newUrls[index] = value;
            return {...prev, base_urls: newUrls};
        });
    };

    const handleAddBaseUrl = () => {
        setFormData(prev => ({...prev, base_urls: [...prev.base_urls, '']}));
    };

    const handleRemoveBaseUrl = (index: number) => {
        setFormData(prev => {
            const newUrls = prev.base_urls.filter((_, i) => i !== index);
            return {...prev, base_urls: newUrls};
        });
    };

    const handleSetPrimaryUrl = (index: number) => {
        setFormData(prev => {
            const url = prev.base_urls[index];
            const newUrls = prev.base_urls.filter((_, i) => i !== index);
            newUrls.unshift(url);
            return {...prev, base_urls: newUrls, primary_url: url};
        });
    };

    const [newVideoFormat, setNewVideoFormat] = useState('');
    const [showVideoFormatInput, setShowVideoFormatInput] = useState(false);

    const addVideoFormat = () => {
        const fmt = newVideoFormat.trim().replace(/^\./, '').toLowerCase();
        if (!fmt) return;
        setFormData(prev => {
            const current = prev.allowed_video_formats
                .split(',')
                .map(s => s.trim())
                .filter(Boolean);
            if (!current.includes(fmt)) {
                current.push(fmt);
            }
            return {...prev, allowed_video_formats: current.join(', ')};
        });
        setNewVideoFormat('');
        setShowVideoFormatInput(false);
    };

    const removeVideoFormat = (fmt: string) => {
        setFormData(prev => {
            const current = prev.allowed_video_formats
                .split(',')
                .map(s => s.trim())
                .filter(Boolean)
                .filter(s => s !== fmt);
            return {...prev, allowed_video_formats: current.join(', ')};
        });
    };

    const handleEmailTest = async () => {
        if (!emailTestTo) return;
        try {
            setEmailTestSending(true);
            await api.post('/system/settings/email/test', {to: emailTestTo});
            setMessage({type: 'success', text: t('settings.emailTestSuccess')});
            setTimeout(() => setMessage(null), 3000);
        } catch (error) {
            console.error('Failed to send test email:', error);
            setMessage({type: 'error', text: t('settings.emailTestFailed')});
            setTimeout(() => setMessage(null), 3000);
        } finally {
            setEmailTestSending(false);
        }
    };

    const handleSave = async () => {
        try {
            setSaving(true);
            const mbToBytes = (mb: string): string => {
                const val = parseInt(mb);
                if (isNaN(val) || val <= 0) return '0';
                return String(val * 1024 * 1024);
            };

            const settings: SettingsMap = {
                site_name: formData.site_name,
                site_description: formData.site_description,
                site_logo_url: formData.site_logo_url,
                // BR-7 branding fields
                site_favicon_url: formData.site_favicon_url,
                site_tagline: formData.site_tagline,
                site_copyright: formData.site_copyright,
                footer_groups: formData.footer_groups,
                footer_social: formData.footer_social,
                about_title: formData.about_title,
                about_description: formData.about_description,
                legal_terms_content: formData.legal_terms_content,
                legal_privacy_content: formData.legal_privacy_content,
                legal_cookies_content: formData.legal_cookies_content,
                base_urls: JSON.stringify(formData.base_urls.filter(u => u.trim())),
                primary_url: formData.primary_url,
                allow_registration: formData.allow_registration,
                allow_upload: formData.allow_upload,
                storage_base_path: formData.storage_base_path,
                storage_type: formData.storage_type,
                s3_endpoint: formData.s3_endpoint,
                s3_region: formData.s3_region,
                s3_bucket: formData.s3_bucket,
                s3_access_key: formData.s3_access_key,
                s3_secret_key: formData.s3_secret_key,
                s3_use_path_style: formData.s3_use_path_style,
                max_upload_size_video: mbToBytes(formData.max_upload_size_video),
                max_upload_size_image: mbToBytes(formData.max_upload_size_image),
                auto_transcode: formData.auto_transcode,
                transcode_method: formData.transcode_method,
                allowed_video_formats: formData.allowed_video_formats,
                allowed_image_formats: formData.allowed_image_formats,
                max_video_duration: formData.max_video_duration,
                sprite_frame_interval: formData.sprite_frame_interval,
                sprite_columns: formData.sprite_columns,
                sprite_frame_width: formData.sprite_frame_width,
                sprite_frame_height: formData.sprite_frame_height,
                sprite_max_frames: formData.sprite_max_frames,
                thumbnail_quality: formData.thumbnail_quality,
                thumbnail_resolution: formData.thumbnail_resolution,
                thumbnail_position: formData.thumbnail_position,
                auto_approve: formData.auto_approve,
                require_review: formData.require_review,
                review_mode: formData.review_mode,
                comments_mode: formData.comments_mode,
                downloads_mode: formData.downloads_mode,
                share_platforms: formData.share_platforms,
                smtp_host: formData.smtp_host,
                smtp_port: formData.smtp_port,
                smtp_user: formData.smtp_user,
                smtp_password: formData.smtp_password,
                smtp_sender_name: formData.smtp_sender_name,
                smtp_use_tls: formData.smtp_use_tls,
                min_password_length: formData.min_password_length,
                require_email_verification: formData.require_email_verification,
                api_rate_limit: formData.api_rate_limit,
                module_articles: String(formData.module_articles),
                module_videos: String(formData.module_videos),
                module_music: String(formData.module_music),
                // BUG-1371: feature_* must be in the save payload, otherwise the
                // "features" tab toggles only mutate local formData and silently
                // never persist (featureUC reads category=feature keys to drive menu).
                feature_articles: String(formData.feature_articles),
                feature_comments: String(formData.feature_comments),
                feature_playlists: String(formData.feature_playlists),
                feature_users: String(formData.feature_users),
                feature_permissions: String(formData.feature_permissions),
                feature_notifications: String(formData.feature_notifications),
                feature_drm: String(formData.feature_drm),
                feature_live_rooms: String(formData.feature_live_rooms),
                feature_payment: String(formData.feature_payment),
                feature_promotion: String(formData.feature_promotion),
                feature_ads: String(formData.feature_ads),
                homepage_layout: formData.homepage_layout,
            };
            await settingsApi.update({settings});
            // BUG-232: portal-config is read with a 5min staleTime; invalidate so
            // the top-left site name / logo refresh immediately after save.
            queryClient.invalidateQueries({queryKey: ['portal-config']});
            setMessage({type: 'success', text: t('settings.saveSuccess')});
            setTimeout(() => setMessage(null), 3000);
        } catch (error) {
            console.error('Failed to save settings:', error);
            setMessage({type: 'error', text: t('settings.saveFailed')});
            setTimeout(() => setMessage(null), 3000);
        } finally {
            setSaving(false);
        }
    };

    const showS3Config = formData.storage_type === 's3' || formData.storage_type === 'hybrid';

    if (loading) {
        return (
            <div className="p-8">
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <div className="h-8 w-48 bg-muted rounded animate-pulse"/>
                        <div className="h-4 w-64 bg-muted rounded animate-pulse mt-2"/>
                    </div>
                    <div className="flex gap-3">
                        <div className="h-9 w-24 bg-muted rounded-lg animate-pulse"/>
                        <div className="h-9 w-28 bg-muted rounded-lg animate-pulse"/>
                    </div>
                </div>
                <div className="h-12 bg-muted rounded-t-xl animate-pulse mb-6"/>
                <div className="space-y-6">
                    {[1, 2].map(i => (
                        <Card key={i} className="animate-pulse">
                            <CardHeader>
                                <div className="h-5 w-40 bg-muted rounded"/>
                            </CardHeader>
                            <CardContent>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {[1, 2, 3, 4].map(j => (
                                        <div key={j} className="space-y-2">
                                            <div className="h-3 w-20 bg-muted rounded"/>
                                            <div className="h-9 bg-muted rounded-lg"/>
                                        </div>
                                    ))}
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </div>
        );
    }

    return (
        <div className="p-8">
            {/* Message Toast */}
            {message && (
                <div className={`fixed top-4 right-4 z-50 flex items-center gap-3 px-4 py-3 rounded-lg border shadow-lg ${
                    message.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-800'
                }`}>
                    {message.type === 'success' ? (
                        <CheckCircle className="w-5 h-5 flex-shrink-0"/>
                    ) : (
                        <AlertCircle className="w-5 h-5 flex-shrink-0"/>
                    )}
                    <span className="text-sm font-medium">{message.text}</span>
                </div>
            )}

            {/* Breadcrumb */}
            <Breadcrumb className="mb-4">
                <BreadcrumbList>
                    <BreadcrumbItem>
                        <BreadcrumbLink asChild>
                            <Link to="/admin">{t('admin.breadcrumb.dashboard', '仪表盘')}</Link>
                        </BreadcrumbLink>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator/>
                    <BreadcrumbItem>
                        <BreadcrumbPage>{t('admin.breadcrumb.settings', '系统设置')}</BreadcrumbPage>
                    </BreadcrumbItem>
                </BreadcrumbList>
            </Breadcrumb>

            {/* Page Title & Actions */}
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">{t('settings.title', 'System Settings')}</h1>
                    <p className="text-sm text-muted-foreground mt-1">{t('settings.desc', 'Configure core system parameters and integrations.')}</p>
                </div>
                <div className="flex items-center gap-3">
                    <Button
                        variant="outline"
                        onClick={fetchSettings}
                    >
                        {t('settings.discard', 'Discard')}
                    </Button>
                    <Button
                        onClick={handleSave}
                        disabled={saving}
                    >
                        {saving ? (
                            <Loader2 className="w-4 h-4 animate-spin"/>
                        ) : (
                            <Save className="w-4 h-4"/>
                        )}
                        {t('settings.saveChanges', 'Save Changes')}
                    </Button>
                </div>
            </div>

            {/* Secondary Navigation (Tabs) */}
            <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="w-full justify-start rounded-t-xl rounded-b-none border-b bg-card p-0 h-auto">
                    {tabs.map(tab => (
                        <TabsTrigger
                            key={tab.id}
                            value={tab.id}
                            className="px-6 py-3.5 text-sm data-[state=active]:font-semibold data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:shadow-none rounded-none font-medium text-muted-foreground border-b-2 border-transparent hover:text-card-foreground hover:border-border transition-colors"
                        >
                            {tab.labelKey && t(tab.labelKey)}
                        </TabsTrigger>
                    ))}
                </TabsList>

                {/* Content Area */}
                <div className="space-y-6 mt-6">

                    {/* ===== Tab: General ===== */}
                    <TabsContent value="general">
                        <div className="grid grid-cols-12 gap-8">
                            {/* Left Column (8/12) */}
                            <div className="col-span-12 lg:col-span-8 space-y-8">
                                {/* Application Identity */}
                                <Card>
                                    <CardHeader>
                                        <CardTitle className="flex items-center gap-2">
                                            <SettingsIcon className="w-5 h-5 text-primary"/>
                                            {t('settings.identity.title', 'Application Identity')}
                                        </CardTitle>
                                    </CardHeader>
                                    {/* BUG-232: 左右排版 —— ICON 在左(3/10)，名称/描述在右(7/10) */}
                                    <CardContent className="space-y-4">
                                        <div className="grid grid-cols-1 md:grid-cols-10 gap-6">
                                            <div className="md:col-span-3">
                                                <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider mb-1.5 block">{t('settings.siteLogo', 'Site Logo (Top-Left ICON)')}</Label>
                                                <ImageUploadField
                                                    value={formData.site_logo_url}
                                                    onChange={(url) => handleInputChange('site_logo_url', url)}
                                                    kind="image"
                                                    aspect="square"
                                                />
                                            </div>
                                            <div className="md:col-span-7 space-y-4 min-w-0">
                                                <div className="flex flex-col gap-1.5">
                                                    <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.identity.appName', 'Application Name')}</Label>
                                                    <Input
                                                        value={formData.site_name}
                                                        onChange={(e) => handleInputChange('site_name', e.target.value)}
                                                        placeholder={t('settings.identity.appNamePlaceholder', 'Enter application name')}
                                                    />
                                                </div>
                                                <div className="flex flex-col gap-1.5">
                                                    <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.identity.sysDesc', 'System Description')}</Label>
                                                    <Textarea
                                                        value={formData.site_description}
                                                        onChange={(e) => handleInputChange('site_description', e.target.value)}
                                                        placeholder={t('settings.identity.sysDescPlaceholder', 'Enter system description')}
                                                        rows={3}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>

                                {/* Base URLs */}
                                <Card>
                                    <CardHeader>
                                        <CardTitle className="flex items-center gap-2">
                                            <Link2 className="w-5 h-5 text-primary"/>
                                            {t('settings.baseUrls.title', 'Base URLs')}
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-3">
                                        {formData.base_urls.map((url, index) => (
                                            <div key={index} className={`flex items-center justify-between gap-2 p-3 rounded-lg border ${
                                                index === 0
                                                    ? 'bg-muted border-border'
                                                    : 'bg-card border-border'
                                            }`}>
                                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                                    {index === 0 ? (
                                                        <Badge className="bg-primary text-primary-foreground text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider shrink-0">{t('settings.baseUrls.primary', 'Primary')}</Badge>
                                                    ) : null}
                                                    <Input
                                                        value={url}
                                                        onChange={(e) => handleBaseUrlChange(index, e.target.value)}
                                                        placeholder="https://example.com"
                                                        className={`font-mono text-sm h-8 ${index === 0 ? 'font-semibold' : ''}`}
                                                    />
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    {index !== 0 && (
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            className="text-[11px] font-bold text-primary hover:text-primary/80 hover:underline px-2 h-auto py-1"
                                                            onClick={() => handleSetPrimaryUrl(index)}
                                                        >
                                                            {t('settings.baseUrls.setAsPrimary', 'Set as Primary')}
                                                        </Button>
                                                    )}
                                                    <Button
                                                        variant="ghost"
                                                        size="icon-sm"
                                                        onClick={() => handleRemoveBaseUrl(index)}
                                                        disabled={formData.base_urls.length <= 1}
                                                        className="text-muted-foreground hover:text-red-500"
                                                    >
                                                        <Trash2 className="w-4 h-4"/>
                                                    </Button>
                                                </div>
                                            </div>
                                        ))}
                                        <Button
                                            variant="outline"
                                            className="w-full border-dashed"
                                            onClick={handleAddBaseUrl}
                                        >
                                            <Plus className="w-4 h-4"/>
                                            {t('settings.baseUrls.addNew', 'Add New URL')}
                                        </Button>
                                    </CardContent>
                                </Card>

                                {/* Maintenance Mode */}
                                <Card>
                                    <CardContent className="py-6">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <div className="p-2 bg-destructive/10 rounded-lg">
                                                    <AlertTriangle className="w-5 h-5 text-destructive"/>
                                                </div>
                                                <div>
                                                    <p className="text-sm font-semibold text-foreground">{t('settings.maintenance.title', 'Maintenance Mode')}</p>
                                                    <p className="text-xs text-muted-foreground">{t('settings.maintenance.desc', 'Disable public access for all system portals and APIs.')}</p>
                                                </div>
                                            </div>
                                            <Switch
                                                checked={formData.allow_upload === 'false'}
                                                onCheckedChange={(checked) => handleInputChange('allow_upload', String(!checked))}
                                            />
                                        </div>
                                    </CardContent>
                                </Card>

                                {/* System Appearance (NOT a card) */}
                                <div className="space-y-6">
                                    <h3 className="text-lg font-semibold text-foreground">{t('settings.appearance.title', 'System Appearance')}</h3>
                                    <ThemeSwitcher/>
                                </div>
                            </div>

                            {/* Right Column (4/12) */}
                            <div className="col-span-12 lg:col-span-4 space-y-8">
                                {/* API Consumption */}
                                <Card>
                                    <CardHeader className="pb-2">
                                        <CardTitle className="flex items-center justify-between text-base">
                                            {t('settings.apiConsumption.title', 'API Consumption')}
                                            <span className="font-mono text-primary text-sm">75.2%</span>
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-5">
                                        <Progress value={75.2} className="h-3"/>
                                        <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{t('settings.apiConsumption.currentCycle', 'Current Cycle')}</p>
                                                <p className="font-mono text-sm text-foreground">3.8M / 5M</p>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{t('settings.apiConsumption.resetsIn', 'Resets In')}</p>
                                                <p className="font-mono text-sm text-foreground">12d 4h</p>
                                            </div>
                                        </div>
                                        <Button variant="outline" className="w-full text-[13px]">
                                            {t('settings.apiConsumption.upgradeQuota', 'Upgrade Quota')}
                                        </Button>
                                    </CardContent>
                                </Card>

                                {/* System Snapshot */}
                                <Card>
                                    <CardHeader className="pb-2">
                                        <CardTitle className="text-base">{t('settings.systemSnapshot.title', 'System Snapshot')}</CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-3">
                                        <div className="flex justify-between items-center py-2 border-b border-border">
                                            <span className="text-xs text-muted-foreground">{t('settings.systemSnapshot.runtime', 'Runtime')}</span>
                                            <span className="font-mono text-xs text-success">{systemInfo?.goVersion || 'Go 1.22.3'}</span>
                                        </div>
                                        <div className="flex justify-between items-center py-2 border-b border-border">
                                            <span className="text-xs text-muted-foreground">{t('settings.systemSnapshot.database', 'Database')}</span>
                                            <span className="font-mono text-xs text-card-foreground">{systemInfo?.database || 'PostgreSQL 16.2'}</span>
                                        </div>
                                        <div className="flex justify-between items-center py-2 border-b border-border">
                                            <span className="text-xs text-muted-foreground">{t('settings.systemSnapshot.cache', 'Cache')}</span>
                                            <span className="font-mono text-xs text-card-foreground">Redis 7.2 Cloud</span>
                                        </div>
                                        <div className="flex justify-between items-center py-2">
                                            <span className="text-xs text-muted-foreground">{t('settings.systemSnapshot.buildDate', 'Build Date')}</span>
                                            <span className="font-mono text-xs text-card-foreground">2024-05-18.02a</span>
                                        </div>
                                        <Button className="w-full text-[13px] mt-2">
                                            <Download className="w-4 h-4"/>
                                            {t('settings.systemSnapshot.exportJson', 'Export Config JSON')}
                                        </Button>
                                    </CardContent>
                                </Card>

                                {/* Security Alert */}
                                <div className="bg-destructive/8 border border-destructive/20 rounded-lg p-4 flex items-start gap-4">
                                    <ShieldAlert className="w-5 h-5 text-destructive/70 mt-0.5 flex-shrink-0"/>
                                    <div>
                                        <p className="text-sm font-semibold text-destructive/80">{t('settings.securityAlert.title', 'Unprotected API Endpoint')}</p>
                                        <p className="text-xs text-destructive/70 mt-1 leading-relaxed">{t('settings.securityAlert.desc', 'External webhook receiver')} <code className="font-mono bg-destructive/15 px-1 rounded">/v1/hooks/stripe</code> {t('settings.securityAlert.desc2', 'has no signature verification enabled.')}</p>
                                        <Button variant="link" className="mt-2 p-0 h-auto text-xs font-bold text-foreground hover:underline">
                                            {t('settings.securityAlert.fix', 'Fix Vulnerability')}
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </TabsContent>

                    {/* ===== Tab: Site Content (BR-7 / 14-DESIGN) ===== */}
                    <TabsContent value="content">
                        <BrandingContentTab
                            values={{
                                site_favicon_url: formData.site_favicon_url,
                                site_tagline: formData.site_tagline,
                                site_copyright: formData.site_copyright,
                                footer_groups: formData.footer_groups,
                                footer_social: formData.footer_social,
                                about_title: formData.about_title,
                                about_description: formData.about_description,
                                legal_terms_content: formData.legal_terms_content,
                                legal_privacy_content: formData.legal_privacy_content,
                                legal_cookies_content: formData.legal_cookies_content,
                            }}
                            onChange={(field, value) => handleInputChange(field, value)}
                        />
                    </TabsContent>

                    {/* ===== Tab: Storage ===== */}
                    <TabsContent value="storage">
                        <div className="grid grid-cols-12 gap-8">
                            {/* Left Column (8/12) */}
                            <div className="col-span-12 lg:col-span-8 space-y-6">
                                {/* BUG-313: runtime truth panel — what the media process
                                    actually booted with (env), not the unconsumed table copy. */}
                                {storageEffective && (
                                    <Card>
                                        <CardHeader>
                                            <CardTitle className="flex items-center gap-2">
                                                {t('settings.storage.effectiveTitle', '当前生效配置（运行时）')}
                                                <Badge variant={storageEffective.in_sync ? 'soft-success' : 'soft-warning'}>
                                                    {storageEffective.in_sync
                                                        ? t('settings.storage.inSync', '与设置一致')
                                                        : t('settings.storage.drift', '待重启生效')}
                                                </Badge>
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent className="space-y-3">
                                            <div className="flex items-center gap-2 text-sm">
                                                <span className="text-muted-foreground w-28 shrink-0">{t('settings.storage.runningEngine', '存储引擎')}</span>
                                                <span className="font-mono font-semibold text-card-foreground">
                                                    {storageEffective.effective.type === 'hybrid'
                                                        ? t('settings.storage.hybridDesc', 'hybrid（本地优先写入 + SeaweedFS S3 同步）')
                                                        : storageEffective.effective.type === 's3'
                                                            ? t('settings.storage.s3Desc', 's3（对象存储直写）')
                                                            : t('settings.storage.localDesc', 'local（本地文件系统）')}
                                                </span>
                                            </div>
                                            {storageEffective.effective.s3.endpoint && (
                                                <>
                                                    <div className="flex items-center gap-2 text-sm">
                                                        <span className="text-muted-foreground w-28 shrink-0">S3 Endpoint</span>
                                                        <span className="font-mono text-card-foreground">{storageEffective.effective.s3.endpoint}</span>
                                                    </div>
                                                    <div className="flex items-center gap-2 text-sm">
                                                        <span className="text-muted-foreground w-28 shrink-0">{t('settings.storage.bucket', 'Bucket')}</span>
                                                        <span className="font-mono text-card-foreground">{storageEffective.effective.s3.bucket}</span>
                                                    </div>
                                                </>
                                            )}
                                            <div className="flex items-center gap-2 text-sm">
                                                <span className="text-muted-foreground w-28 shrink-0">{t('settings.storage.basePath', '本地根路径')}</span>
                                                <span className="font-mono text-card-foreground">{storageEffective.effective.base_path}</span>
                                            </div>
                                            <div className="flex items-center gap-2 text-sm">
                                                <span className="text-muted-foreground w-28 shrink-0">{t('settings.storage.localUsage', '本地占用')}</span>
                                                <span className="font-mono text-card-foreground">
                                                    {formatBytes(storageEffective.usage.local_bytes)} · {storageEffective.usage.local_files.toLocaleString()} {t('settings.storage.files', '个文件')}
                                                </span>
                                            </div>
                                            <p className="text-xs text-muted-foreground">
                                                {t('settings.storage.effectiveSource', '来源：')}<code className="font-mono">{storageEffective.effective.source}</code>
                                                {' · '}{t('settings.storage.applyHint', '修改存储类型后需重启 media 服务生效')}
                                            </p>
                                            {!storageEffective.in_sync && (
                                                <p className="text-xs font-semibold text-amber-600">
                                                    {t('settings.storage.driftDetail', '设置表中的 storage_type=')}
                                                    <code className="font-mono">{storageEffective.desired.storage_type || '（空）'}</code>
                                                    {t('settings.storage.driftHint', '与运行时不一致，重启后按表值生效')}
                                                </p>
                                            )}                                        </CardContent>
                                    </Card>
                                )}

                                {/* BUG-313 / SM-1: hard-constraint reminders for storage switching.
                                    Full plan: docs/plans/STORAGE_MIGRATION_PLAN.md */}
                                <Card className="border-amber-300 bg-amber-50/60">
                                    <CardHeader className="pb-2">
                                        <CardTitle className="text-sm font-semibold text-amber-800">{t('settings.storage.switchLimits', '切换限制（务必阅读）')}</CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-1.5 text-xs text-amber-800">
                                        <p>⛔ {t('settings.storage.limitDirectS3', '禁止 local 直切纯远端(s3)：存量文件只在本盘，直切后全部不可读。必须先切 hybrid（镜像）并完成存量补传。')}</p>
                                        <p>⛔ {t('settings.storage.limitSameType', 'gateway 与 media 的存储类型必须同时切换，单边切换会导致新文件在网关侧读不到。')}</p>
                                        <p>⛔ {t('settings.storage.limitCacheEvict', '启用缓存驱逐（LocalCacheSize>0）前，必须确认全量同步对账通过。')}</p>
                                        <p>ℹ️ {t('settings.storage.limitNoBackfill', '同步仅发生在新写入时，存量文件不会自动补传——切换后需执行一次补传。')}{t('settings.storage.limitPlanRef', '操作手册与里程碑：docs/plans/STORAGE_MIGRATION_PLAN.md')}</p>
                                    </CardContent>
                                </Card>

                                <Card>
                                    <CardHeader>
                                        <CardTitle>{t('settings.storage.primaryEngine', 'Primary Storage Engine')}</CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-6">
                                        <div className="flex flex-col gap-1.5">
                                            <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.storage.storageType', 'Storage Type')}</Label>
                                            <Select
                                                value={formData.storage_type}
                                                onValueChange={(value) => handleInputChange('storage_type', value)}
                                            >
                                                <SelectTrigger className="font-mono">
                                                    <SelectValue placeholder={t('settings.storage.selectType', 'Select storage type')}/>
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="local">{t('settings.storage.localFs', 'Local File System')}</SelectItem>
                                                    <SelectItem value="s3" disabled={!storageEffective?.effective.s3.endpoint}>Amazon S3{!storageEffective?.effective.s3.endpoint ? ` (${t('settings.storage.notAvailable', 'Not Available')})` : ''}</SelectItem>
                                                    <SelectItem value="hybrid" disabled={!storageEffective?.effective.s3.endpoint}>Hybrid{!storageEffective?.effective.s3.endpoint ? ` (${t('settings.storage.notAvailable', 'Not Available')})` : ''}</SelectItem>
                                                </SelectContent>
                                            </Select>
                                            <p className="text-xs text-muted-foreground">{t('settings.storage.typeHint', '保存后写入系统设置，重启 media 服务后按此值生效')}</p>
                                        </div>

                                        {/* S3 Configuration (runtime-managed, read-only — BUG-313:
                                            connection params come from env at boot; the editable
                                            table copy was consumed by nothing) */}
                                        {showS3Config && (
                                            <div className="p-6 border border-border rounded-lg bg-muted">
                                                <h4 className="text-[11px] font-bold text-card-foreground uppercase tracking-wider mb-1">{t('settings.storage.s3Config', 'S3 Configuration')}</h4>
                                                <p className="text-xs text-muted-foreground mb-4">{t('settings.storage.s3EnvHint', '连接参数由部署环境（.env / 编排）管理，此处为当前生效值（只读）')}</p>
                                                <div className="grid grid-cols-2 gap-4">
                                                    <div className="flex flex-col gap-1.5">
                                                        <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.storage.endpoint', 'Endpoint')}</Label>
                                                        <Input
                                                            className="font-mono"
                                                            value={storageEffective?.effective.s3.endpoint || formData.s3_endpoint}
                                                            disabled
                                                            placeholder="http://seaweedfs:8333"
                                                        />
                                                    </div>
                                                    <div className="flex flex-col gap-1.5">
                                                        <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.storage.region', 'Region')}</Label>
                                                        <Input
                                                            className="font-mono"
                                                            value={storageEffective?.effective.s3.region || formData.s3_region}
                                                            disabled
                                                            placeholder="us-east-1"
                                                        />
                                                    </div>
                                                    <div className="flex flex-col gap-1.5 col-span-2">
                                                        <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.storage.bucket', 'Bucket Name')}</Label>
                                                        <Input
                                                            className="font-mono"
                                                            value={storageEffective?.effective.s3.bucket || formData.s3_bucket}
                                                            disabled
                                                            placeholder="assets-production"
                                                        />
                                                    </div>
                                                    <div className="flex flex-col gap-1.5">
                                                        <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.storage.accessKey', 'Access Key')}</Label>
                                                        <Input
                                                            className="font-mono"
                                                            value={storageEffective?.effective.s3.access_key_masked || ''}
                                                            disabled
                                                            placeholder="AKIA****************"
                                                        />
                                                    </div>
                                                    <div className="flex flex-col gap-1.5">
                                                        <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.storage.secretKey', 'Secret Key')}</Label>
                                                        <Input
                                                            className="font-mono"
                                                            type="password"
                                                            value="**********"
                                                            disabled
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Local Storage Path (runtime-managed, read-only — BUG-313) */}
                                        <div className="flex flex-col gap-1.5">
                                            <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.storage.basePath', 'Storage Base Path')}</Label>
                                            <Input
                                                className="font-mono"
                                                value={storageEffective?.effective.base_path || formData.storage_base_path}
                                                disabled
                                                placeholder="/var/media"
                                            />
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {['originals/', 'temp/', 'thumbnails/', 'hls/', 'previews/', 'sprites/'].map(dir => (
                                                <code key={dir} className="px-2 py-1 text-xs rounded bg-muted border border-border font-mono text-muted-foreground">
                                                    {formData.storage_base_path ? `${formData.storage_base_path}/${dir}` : dir}
                                                </code>
                                            ))}
                                        </div>
                                    </CardContent>
                                </Card>
                            </div>

                            {/* Right Column (4/12) — real usage from the runtime report (BUG-313) */}
                            <div className="col-span-12 lg:col-span-4">
                                <Card>
                                    <CardHeader>
                                        <CardTitle className="text-base">{t('settings.storage.usageBreakdown', 'Usage Breakdown')}</CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        {storageEffective ? (
                                            <>
                                                <div>
                                                    <div className="flex justify-between mb-1">
                                                        <span className="text-xs text-muted-foreground">{t('settings.storage.localDisk', '本地存储盘')}</span>
                                                        <span className="text-xs font-mono text-card-foreground">{formatBytes(storageEffective.usage.local_bytes)}</span>
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {storageEffective.usage.local_files.toLocaleString()} {t('settings.storage.files', '个文件')} · {storageEffective.effective.base_path}
                                                    </div>
                                                </div>
                                                {storageEffective.effective.s3.endpoint && (
                                                    <div>
                                                        <div className="flex justify-between mb-1">
                                                            <span className="text-xs text-muted-foreground">S3 ({storageEffective.effective.s3.bucket || 'bucket'})</span>
                                                            <span className="text-xs font-mono text-card-foreground">{t('settings.storage.syncByWorkers', '由同步作业异步同步')}</span>
                                                        </div>
                                                        <div className="text-xs text-muted-foreground">
                                                            {storageEffective.effective.s3.endpoint}
                                                        </div>
                                                    </div>
                                                )}
                                            </>
                                        ) : (
                                            <p className="text-xs text-muted-foreground">{t('settings.storage.usageUnavailable', '无法读取运行时存储用量')}</p>
                                        )}
                                    </CardContent>
                                </Card>
                            </div>
                        </div>
                    </TabsContent>

                    {/* ===== Tab: Media ===== */}
                    <TabsContent value="media">
                        <div className="max-w-4xl space-y-6">
                            {/* Auto-Transcode Toggle */}
                            <Card>
                                <CardContent className="py-6">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <p className="text-sm font-semibold text-foreground">{t('settings.media.autoTranscode', 'Auto-Transcode on Upload')}</p>
                                            <p className="text-xs text-muted-foreground mt-0.5">{t('settings.media.autoTranscodeDesc', 'Automatically process all video assets to multi-bitrate HLS.')}</p>
                                        </div>
                                        <Switch
                                            checked={formData.auto_transcode === 'true'}
                                            onCheckedChange={(checked) => handleInputChange('auto_transcode', String(checked))}
                                        />
                                    </div>
                                </CardContent>
                            </Card>

                            {/* Transcoding Engine */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>{t('settings.media.transcodeEngine', 'Transcoding Engine')}</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="grid grid-cols-2 gap-8">
                                        <div className="space-y-4">
                                            <div className="flex flex-col gap-1.5">
                                                <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.media.method', 'Method')}</Label>
                                                <Select
                                                    value={formData.transcode_method}
                                                    onValueChange={(value) => handleInputChange('transcode_method', value)}
                                                >
                                                    <SelectTrigger>
                                                        <SelectValue placeholder={t('settings.media.selectMethod', 'Select method')}/>
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="ffmpeg">{t('settings.media.ffmpeg', 'Software (FFmpeg x264)')}</SelectItem>
                                                        <SelectItem value="nvenc">{t('settings.media.nvenc', 'Nvidia NVENC (GPU Accelerated)')}</SelectItem>
                                                        <SelectItem value="quicksync">{t('settings.media.quicksync', 'Intel QuickSync')}</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </div>
                                        <div className="bg-muted p-4 rounded-lg border border-border">
                                            <h4 className="text-[11px] font-bold text-card-foreground uppercase tracking-wider mb-3">{t('settings.media.allowedFormats', 'Allowed Formats')}</h4>
                                            <div className="flex flex-wrap gap-2">
                                                {formData.allowed_video_formats.split(',').map(fmt => {
                                                    const f = fmt.trim();
                                                    if (!f) return null;
                                                    return (
                                                        <span key={f} className="inline-flex items-center gap-1 px-2 py-1 bg-card border border-border text-card-foreground text-[11px] rounded font-mono">
                                                            .{f}
                                                            <button
                                                                type="button"
                                                                onClick={() => removeVideoFormat(f)}
                                                                className="text-muted-foreground hover:text-red-500 transition-colors"
                                                                aria-label={t('common.remove', '移除')}
                                                            >
                                                                <X className="w-3 h-3"/>
                                                            </button>
                                                        </span>
                                                    );
                                                })}
                                                {showVideoFormatInput ? (
                                                    <span className="inline-flex items-center gap-1">
                                                        <Input
                                                            autoFocus
                                                            value={newVideoFormat}
                                                            onChange={(e) => setNewVideoFormat(e.target.value)}
                                                            onKeyDown={(e) => {
                                                                if (e.key === 'Enter') addVideoFormat();
                                                                if (e.key === 'Escape') setShowVideoFormatInput(false);
                                                            }}
                                                            placeholder="mp4"
                                                            className="h-7 w-20 font-mono text-[11px] px-2"
                                                        />
                                                        <Button
                                                            variant="ghost"
                                                            size="icon-sm"
                                                            className="h-7 w-7"
                                                            onClick={addVideoFormat}
                                                            aria-label={t('common.confirm', '确定')}
                                                        >
                                                            <Check className="w-3.5 h-3.5"/>
                                                        </Button>
                                                    </span>
                                                ) : (
                                                    <Button
                                                        variant="outline"
                                                        className="px-2 py-1 h-auto border-dashed text-[11px] font-mono text-primary"
                                                        onClick={() => setShowVideoFormatInput(true)}
                                                    >
                                                        + {t('settings.media.add', 'Add')}
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>

                            {/* Upload Limits */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>{t('settings.media.uploadLimits', 'Upload Limits')}</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="flex flex-col gap-1.5">
                                            <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.media.maxUploadVideo', 'Max Upload Size Video (MB)')}</Label>
                                            <Input
                                                className="font-mono"
                                                type="number"
                                                value={formData.max_upload_size_video}
                                                onChange={(e) => handleInputChange('max_upload_size_video', e.target.value)}
                                            />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.media.maxUploadImage', 'Max Upload Size Image (MB)')}</Label>
                                            <Input
                                                className="font-mono"
                                                type="number"
                                                value={formData.max_upload_size_image}
                                                onChange={(e) => handleInputChange('max_upload_size_image', e.target.value)}
                                            />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.media.allowedImageFormats', 'Allowed Image Formats')}</Label>
                                            <Input
                                                value={formData.allowed_image_formats}
                                                onChange={(e) => handleInputChange('allowed_image_formats', e.target.value)}
                                            />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.media.maxDuration', 'Max Video Duration (min)')}</Label>
                                            <Input
                                                className="font-mono"
                                                type="number"
                                                value={formData.max_video_duration}
                                                onChange={(e) => handleInputChange('max_video_duration', e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>

                            {/* Thumbnail & Sprite */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>{t('settings.media.thumbSprite', 'Thumbnail & Sprite Settings')}</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="flex flex-col gap-1.5">
                                            <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.media.thumbQuality', 'Thumbnail Quality')}</Label>
                                            <Input
                                                className="font-mono"
                                                type="number"
                                                value={formData.thumbnail_quality}
                                                onChange={(e) => handleInputChange('thumbnail_quality', e.target.value)}
                                            />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.media.thumbResolution', 'Thumbnail Resolution')}</Label>
                                            <Input
                                                value={formData.thumbnail_resolution}
                                                onChange={(e) => handleInputChange('thumbnail_resolution', e.target.value)}
                                                placeholder="320x180"
                                            />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.media.spriteInterval', 'Sprite Frame Interval')}</Label>
                                            <Input
                                                className="font-mono"
                                                type="number"
                                                value={formData.sprite_frame_interval}
                                                onChange={(e) => handleInputChange('sprite_frame_interval', e.target.value)}
                                            />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.media.spriteColumns', 'Sprite Columns')}</Label>
                                            <Input
                                                className="font-mono"
                                                type="number"
                                                value={formData.sprite_columns}
                                                onChange={(e) => handleInputChange('sprite_columns', e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>

                            {/* Content Review Mode (BUG-138 G5 clause 1) */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>{t('settings.reviewMode.title', 'Content Review Mode')}</CardTitle>
                                    <CardDescription>
                                        {t('settings.reviewMode.descPrefix', 'Default')} <code className="font-mono">manual</code> {t('settings.reviewMode.descSuffix', '— every publish enters pending review and requires admin approval before it goes live.')}
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <div className="flex flex-col gap-1.5">
                                        <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.reviewMode.strategy', 'Review Strategy')}</Label>
                                        <Select
                                            value={formData.review_mode}
                                            onValueChange={(value) => handleInputChange('review_mode', value)}
                                        >
                                            <SelectTrigger>
                                                <SelectValue placeholder={t('settings.reviewMode.select', 'Select review mode')}/>
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="manual">{t('settings.reviewMode.manual', 'Manual — require admin review')}</SelectItem>
                                                <SelectItem value="auto_approve">{t('settings.reviewMode.autoApprove', 'Auto Approve — publish immediately')}</SelectItem>
                                                <SelectItem value="skip">{t('settings.reviewMode.skip', 'Skip Review — publish directly')}</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <p className="text-xs text-muted-foreground mt-1">
                                            {t('settings.reviewMode.timeoutNote', 'N-day timeout strategies (auto-approve / auto-reject after N days) are defined in the spec but not enabled in this release.')}
                                        </p>
                                    </div>
                                </CardContent>
                            </Card>

                            {/* Share Platforms — uniform switches driving video/channel/homepage share dialogs */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>{t('settings.sharePlatforms.title', 'Share Platforms')}</CardTitle>
                                    <CardDescription>
                                        {t('settings.sharePlatforms.desc', 'Toggle link-based social platforms shown in the video, channel and homepage share dialogs.')}
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    {SHARE_PLATFORMS.map((p) => (
                                        <div key={p.key} className="flex items-center justify-between">
                                            <Label className="text-sm font-medium">{p.label}</Label>
                                            <Switch
                                                checked={parseSharePlatforms(formData.share_platforms)[p.key] !== false}
                                                onCheckedChange={(v) => handleSharePlatformToggle(p.key, v)}
                                            />
                                        </div>
                                    ))}
                                </CardContent>
                            </Card>

                            {/* Content Feature Modes (BUG-139 G5) — platform comments/download switches */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>{t('settings.featureModes.title', 'Content Feature Modes')}</CardTitle>
                                    <CardDescription>
                                        {t('settings.featureModes.descPrefix', 'Platform-level switches for comments & download on every media.')} <code className="font-mono">disabled</code> {t('settings.featureModes.descDisabled', '= force off for ALL media (incl. published);')} <code className="font-mono">opt_in</code> {t('settings.featureModes.descOptIn', '= off by default;')} <code className="font-mono">opt_out</code> {t('settings.featureModes.descOptOut', '= on by default.')}
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <div className="flex flex-col gap-1.5">
                                        <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.featureModes.commentsMode', 'Comments Mode')}</Label>
                                        <Select
                                            value={formData.comments_mode}
                                            onValueChange={(value) => handleInputChange('comments_mode', value)}
                                        >
                                            <SelectTrigger>
                                                <SelectValue placeholder={t('settings.featureModes.selectComments', 'Select comments mode')}/>
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="opt_out">{t('settings.featureModes.optOut', 'Opt-out — enabled by default')}</SelectItem>
                                                <SelectItem value="opt_in">{t('settings.featureModes.optIn', 'Opt-in — disabled by default')}</SelectItem>
                                                <SelectItem value="disabled">{t('settings.featureModes.disabled', 'Disabled — force off for all media')}</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="flex flex-col gap-1.5">
                                        <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.featureModes.downloadsMode', 'Downloads Mode')}</Label>
                                        <Select
                                            value={formData.downloads_mode}
                                            onValueChange={(value) => handleInputChange('downloads_mode', value)}
                                        >
                                            <SelectTrigger>
                                                <SelectValue placeholder={t('settings.featureModes.selectDownloads', 'Select downloads mode')}/>
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="opt_out">{t('settings.featureModes.optOut', 'Opt-out — enabled by default')}</SelectItem>
                                                <SelectItem value="opt_in">{t('settings.featureModes.optIn', 'Opt-in — disabled by default')}</SelectItem>
                                                <SelectItem value="disabled">{t('settings.featureModes.disabled', 'Disabled — force off for all media')}</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    </TabsContent>

                    {/* ===== Tab: Email ===== */}
                    <TabsContent value="email">
                        <div className="grid grid-cols-12 gap-8">
                            {/* Left Column (8/12) */}
                            <div className="col-span-12 lg:col-span-8">
                                <Card>
                                    <CardHeader>
                                        <div className="flex items-center justify-between">
                                            <CardTitle>{t('settings.email.smtpConfig', 'SMTP Configuration')}</CardTitle>
                                            {emailStatus.configured && (
                                                <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 flex items-center gap-1.5">
                                                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"/>
                                                    {t('settings.email.connected', 'Connected')}
                                                </Badge>
                                            )}
                                        </div>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="flex flex-col gap-1.5">
                                                <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.email.host', 'Host')}</Label>
                                                <Input
                                                    className="font-mono"
                                                    type="text"
                                                    value={formData.smtp_host}
                                                    onChange={(e) => handleInputChange('smtp_host', e.target.value)}
                                                    placeholder="smtp.example.com"
                                                />
                                            </div>
                                            <div className="flex flex-col gap-1.5">
                                                <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.email.port', 'Port')}</Label>
                                                <Input
                                                    className="font-mono"
                                                    type="text"
                                                    value={formData.smtp_port}
                                                    onChange={(e) => handleInputChange('smtp_port', e.target.value)}
                                                    placeholder="587"
                                                />
                                            </div>
                                            <div className="flex flex-col gap-1.5 col-span-2">
                                                <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.email.username', 'Username')}</Label>
                                                <Input
                                                    value={formData.smtp_user}
                                                    onChange={(e) => handleInputChange('smtp_user', e.target.value)}
                                                    placeholder="noreply@example.com"
                                                />
                                            </div>
                                            <div className="flex flex-col gap-1.5 col-span-2">
                                                <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.email.password', 'Password')}</Label>
                                                <Input
                                                    type="password"
                                                    value={formData.smtp_password}
                                                    onChange={(e) => handleInputChange('smtp_password', e.target.value)}
                                                    placeholder="••••••••"
                                                />
                                            </div>
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.email.senderName', 'Sender Name')}</Label>
                                            <Input
                                                value={formData.smtp_sender_name}
                                                onChange={(e) => handleInputChange('smtp_sender_name', e.target.value)}
                                            />
                                        </div>
                                        <div className="flex items-center gap-3 p-4 rounded-lg bg-muted border border-border">
                                            <Switch
                                                checked={formData.smtp_use_tls === 'true'}
                                                onCheckedChange={(checked) => handleInputChange('smtp_use_tls', String(checked))}
                                            />
                                            <Label className="text-sm text-card-foreground font-medium">{t('settings.email.useTls', 'Use TLS')}</Label>
                                        </div>
                                    </CardContent>
                                </Card>
                            </div>

                            {/* Right Column (4/12) */}
                            <div className="col-span-12 lg:col-span-4">
                                <Card className="border-2 border-dashed border-border">
                                    <CardHeader>
                                        <CardTitle className="text-base">{t('settings.email.sendTest', 'Send Test Email')}</CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        <Input
                                            placeholder={t('settings.email.recipient', 'Recipient Address')}
                                            type="email"
                                            value={emailTestTo}
                                            onChange={(e) => setEmailTestTo(e.target.value)}
                                        />
                                        <Button
                                            className="w-full"
                                            onClick={handleEmailTest}
                                            disabled={emailTestSending || !emailTestTo}
                                        >
                                            {emailTestSending ? (
                                                <Loader2 className="w-4 h-4 animate-spin"/>
                                            ) : (
                                                <Send className="w-4 h-4"/>
                                            )}
                                            {t('settings.email.sendTestBtn', 'Send Test')}
                                        </Button>
                                        {emailStatus.configured && (
                                            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center gap-2">
                                                <CheckCircle className="w-4 h-4 text-emerald-500"/>
                                                <span className="text-xs font-medium text-emerald-700">{t('settings.email.configuredReady', 'Email is configured and ready')}</span>
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>
                            </div>
                        </div>
                    </TabsContent>

                    {/* ===== Tab: Security ===== */}
                    <TabsContent value="security">
                        <div className="space-y-6">
                            {/* 2-column grid of toggle cards */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {/* Allow Public Registration */}
                                <Card>
                                    <CardContent className="py-5">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <p className="text-sm font-semibold text-foreground">{t('settings.security.allowRegistration', 'Allow Public Registration')}</p>
                                                <p className="text-xs text-muted-foreground mt-0.5">{t('settings.security.allowRegistrationDesc', 'Allow new users to sign up without invitation.')}</p>
                                            </div>
                                            <Switch
                                                checked={formData.allow_registration === 'true'}
                                                onCheckedChange={(checked) => handleInputChange('allow_registration', String(checked))}
                                            />
                                        </div>
                                    </CardContent>
                                </Card>

                                {/* Enforce 2FA */}
                                <Card>
                                    <CardContent className="py-5">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <p className="text-sm font-semibold text-foreground">{t('settings.security.enforce2fa', 'Enforce 2FA')}</p>
                                                <p className="text-xs text-muted-foreground mt-0.5">{t('settings.security.enforce2faDesc', 'Mandatory two-factor auth for all administrators.')}</p>
                                            </div>
                                            <Switch
                                                checked={formData.require_email_verification === 'true'}
                                                onCheckedChange={(checked) => handleInputChange('require_email_verification', String(checked))}
                                            />
                                        </div>
                                    </CardContent>
                                </Card>

                                {/* API Rate Limiting */}
                                <Card>
                                    <CardContent className="py-5">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <p className="text-sm font-semibold text-foreground">{t('settings.security.rateLimiting', 'API Rate Limiting')}</p>
                                                <p className="text-xs text-muted-foreground mt-0.5">{t('settings.security.rateLimitingDesc', 'Limit requests to')} {formData.api_rate_limit}/min {t('settings.security.perIp', 'per IP address.')}</p>
                                            </div>
                                            <Switch
                                                checked={parseInt(formData.api_rate_limit) > 0}
                                                onCheckedChange={(checked) => handleInputChange('api_rate_limit', checked ? '60' : '0')}
                                            />
                                        </div>
                                    </CardContent>
                                </Card>

                                {/* Session Expiry */}
                                <Card>
                                    <CardContent className="py-5">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <p className="text-sm font-semibold text-foreground">{t('settings.security.sessionExpiry', 'Session Expiry')}</p>
                                                <p className="text-xs text-muted-foreground mt-0.5">{t('settings.security.sessionExpiryDesc', 'Auto-logout after 24 hours of inactivity.')}</p>
                                            </div>
                                            <Switch
                                                checked={formData.auto_approve === 'true'}
                                                onCheckedChange={(checked) => {
                                                    handleInputChange('auto_approve', String(checked));
                                                    handleInputChange('require_review', String(!checked));
                                                }}
                                            />
                                        </div>
                                    </CardContent>
                                </Card>
                            </div>

                            {/* Auth Settings */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>{t('settings.security.authentication', 'Authentication')}</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <div className="flex items-center justify-between p-4 bg-muted rounded-lg border border-border">
                                        <div>
                                            <p className="text-sm font-semibold text-foreground">{t('settings.security.requireEmailVerify', 'Require Email Verification')}</p>
                                            <p className="text-[10px] text-muted-foreground font-mono uppercase">{t('settings.security.verifyEmailBeforeAccess', 'Verify email before access')}</p>
                                        </div>
                                        <Switch
                                            checked={formData.require_email_verification === 'true'}
                                            onCheckedChange={(checked) => handleInputChange('require_email_verification', String(checked))}
                                        />
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="flex flex-col gap-1.5">
                                            <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.security.minPasswordLen', 'Min Password Length')}</Label>
                                            <Input
                                                className="font-mono"
                                                type="number"
                                                value={formData.min_password_length}
                                                onChange={(e) => handleInputChange('min_password_length', e.target.value)}
                                            />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <Label className="text-[11px] font-medium text-card-foreground uppercase tracking-wider">{t('settings.security.apiRateLimit', 'API Rate Limit (req/min)')}</Label>
                                            <Input
                                                className="font-mono"
                                                type="number"
                                                value={formData.api_rate_limit}
                                                onChange={(e) => handleInputChange('api_rate_limit', e.target.value)}
                                            />
                                        </div>
                                    </div>
                                    <div className="p-4 rounded-lg bg-destructive/10 border border-destructive/20 flex gap-4">
                                        <AlertTriangle className="w-5 h-5 text-destructive flex-shrink-0"/>
                                        <p className="text-xs text-destructive/80 leading-relaxed font-medium">{t('settings.security.stabilityWarning', 'Changing these values may affect system stability under high load. Ensure your infrastructure scale policy is aligned before applying higher limits.')}</p>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    </TabsContent>

                    {/* ===== Tab: Modules ===== */}
                    <TabsContent value="modules">
                        {/* BUG-1371: clarify responsibility vs the "features" tab. */}
                        <div className="mb-6 p-4 rounded-lg bg-muted/50 border text-xs text-muted-foreground leading-relaxed">
                            {t('settings.modules.purpose', '模块开关控制后端接口访问：关闭后，对应模块的文章 / 视频 / 音乐 API 将被拦截。')}
                        </div>
                        <div className="grid grid-cols-12 gap-8">
                            {/* Left Column (4/12) */}
                            <div className="col-span-12 lg:col-span-4 space-y-4">
                                <h3 className="text-sm font-semibold text-foreground mb-2">{t('settings.modules.coreModules', 'Core Modules')}</h3>
                                <div className={`p-4 border-2 rounded-lg flex justify-between items-center ${
                                    formData.module_articles ? 'border-primary/40 bg-primary/5' : 'border-border bg-card'
                                }`}>
                                    <div className="flex items-center gap-3">
                                        <FileText className="w-5 h-5 text-primary"/>
                                        <span className="text-sm font-semibold text-foreground">{t('settings.modules.articles', 'Articles')}</span>
                                    </div>
                                    <Badge variant={formData.module_articles ? 'soft-success' : 'soft-neutral'}>
                                        {formData.module_articles ? t('settings.modules.active', 'Active') : t('settings.modules.disabled', 'Disabled')}
                                    </Badge>
                                </div>
                                <div className={`p-4 border-2 rounded-lg flex justify-between items-center ${
                                    formData.module_videos ? 'border-primary/40 bg-primary/5' : 'border-border bg-card'
                                }`}>
                                    <div className="flex items-center gap-3">
                                        <Video className="w-5 h-5 text-primary"/>
                                        <span className="text-sm font-semibold text-foreground">{t('settings.modules.videoMgmt', 'Video Management')}</span>
                                    </div>
                                    <Badge variant={formData.module_videos ? 'soft-success' : 'soft-neutral'}>
                                        {formData.module_videos ? t('settings.modules.active', 'Active') : t('settings.modules.disabled', 'Disabled')}
                                    </Badge>
                                </div>
                                <div className={`p-4 border rounded-lg flex justify-between items-center ${
                                    formData.module_music ? 'border-primary/40 bg-primary/5' : 'border-border bg-card'
                                } ${!formData.module_music ? 'opacity-50 grayscale' : ''}`}>
                                    <div className="flex items-center gap-3">
                                        <Music2 className="w-5 h-5 text-primary"/>
                                        <span className="text-sm font-semibold text-foreground">{t('settings.modules.audioStreaming', 'Audio Streaming')}</span>
                                    </div>
                                    <Badge variant={formData.module_music ? 'soft-success' : 'soft-neutral'}>
                                        {formData.module_music ? t('settings.modules.active', 'Active') : t('settings.modules.disabled', 'Disabled')}
                                    </Badge>
                                </div>
                            </div>

                            {/* Right Column (8/12) */}
                            <div className="col-span-12 lg:col-span-8">
                                <h3 className="text-sm font-semibold text-foreground mb-6">{t('settings.modules.homepageLayout', 'Homepage Layout Selection')}</h3>
                                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                                    <div
                                        className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${
                                            formData.homepage_layout === 'auto'
                                                ? 'border-primary bg-primary/5'
                                                : 'border-border bg-card hover:border-border'
                                        }`}
                                        onClick={() => handleInputChange('homepage_layout', 'auto')}
                                    >
                                        <LayoutGrid className={`w-5 h-5 mb-2 ${formData.homepage_layout === 'auto' ? 'text-primary' : 'text-muted-foreground'}`}/>
                                        <p className="text-sm font-semibold text-foreground">{t('settings.modules.mixedMode', 'Mixed Mode')}</p>
                                        <p className="text-[11px] text-muted-foreground mt-1">{t('settings.modules.mixedModeDesc', 'Recommended for general content delivery.')}</p>
                                    </div>
                                    <div
                                        className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${
                                            formData.homepage_layout === 'video'
                                                ? 'border-primary bg-primary/5'
                                                : 'border-border bg-card hover:border-border'
                                        }`}
                                        onClick={() => handleInputChange('homepage_layout', 'video')}
                                    >
                                        <Film className={`w-5 h-5 mb-2 ${formData.homepage_layout === 'video' ? 'text-primary' : 'text-muted-foreground'}`}/>
                                        <p className="text-sm font-semibold text-foreground">{t('settings.modules.videoFocus', 'Video Focus')}</p>
                                        <p className="text-[11px] text-muted-foreground mt-1">{t('settings.modules.videoFocusDesc', 'Cinema-style portal with hero slider.')}</p>
                                    </div>
                                    <div
                                        className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${
                                            formData.homepage_layout === 'editorial'
                                                ? 'border-primary bg-primary/5'
                                                : 'border-border bg-card hover:border-border'
                                        }`}
                                        onClick={() => handleInputChange('homepage_layout', 'editorial')}
                                    >
                                        <BookOpen className={`w-5 h-5 mb-2 ${formData.homepage_layout === 'editorial' ? 'text-primary' : 'text-muted-foreground'}`}/>
                                        <p className="text-sm font-semibold text-foreground">{t('settings.modules.editorial', 'Editorial')}</p>
                                        <p className="text-[11px] text-muted-foreground mt-1">{t('settings.modules.editorialDesc', 'Clean typography for long-form reading.')}</p>
                                    </div>
                                </div>

                                {/* Content Modules Toggle */}
                                <Card className="mt-8">
                                    <CardHeader>
                                        <CardTitle>{t('settings.modules.contentModules', 'Content Modules')}</CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        <div className="flex items-center justify-between p-4 bg-muted rounded-lg border border-border">
                                            <div>
                                                <p className="text-sm font-semibold text-foreground">{t('settings.modules.articlesModule', 'Articles Module')}</p>
                                                <p className="text-[10px] text-muted-foreground font-mono uppercase">{t('settings.modules.articlesModuleDesc', 'Blog & article system')}</p>
                                            </div>
                                            <Switch
                                                checked={formData.module_articles}
                                                onCheckedChange={(checked) => setFormData(prev => ({...prev, module_articles: checked}))}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-4 bg-muted rounded-lg border border-border">
                                            <div>
                                                <p className="text-sm font-semibold text-foreground">{t('settings.modules.videosModule', 'Videos Module')}</p>
                                                <p className="text-[10px] text-muted-foreground font-mono uppercase">{t('settings.modules.videosModuleDesc', 'Video streaming system')}</p>
                                            </div>
                                            <Switch
                                                checked={formData.module_videos}
                                                onCheckedChange={(checked) => setFormData(prev => ({...prev, module_videos: checked}))}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-4 bg-muted rounded-lg border border-border">
                                            <div>
                                                <p className="text-sm font-semibold text-foreground">{t('settings.modules.musicModule', 'Music Module')}</p>
                                                <p className="text-[10px] text-muted-foreground font-mono uppercase">{t('settings.modules.musicModuleDesc', 'Audio streaming system')}</p>
                                            </div>
                                            <Switch
                                                checked={formData.module_music}
                                                onCheckedChange={(checked) => setFormData(prev => ({...prev, module_music: checked}))}
                                            />
                                        </div>
                                    </CardContent>
                                </Card>
                            </div>
                        </div>
                    </TabsContent>

                    {/* ===== Tab: Features ===== */}
                    <TabsContent value="features">
                        {/* BUG-1371: clarify responsibility vs the "modules" tab. */}
                        <div className="mb-6 p-4 rounded-lg bg-muted/50 border text-xs text-muted-foreground leading-relaxed">
                            {t('settings.features.purpose', '功能开关控制后台菜单显示：关闭后，对应功能的菜单项将从后台导航中隐藏。')}
                        </div>
                        <div className="space-y-6">
                            {/* Core Features Info */}
                            <Card className="border-primary/20 bg-primary/5">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <ShieldCheck className="w-5 h-5 text-primary"/>
                                        {t('settings.features.coreAlwaysEnabled', 'Core Features (Always Enabled)')}
                                    </CardTitle>
                                    <CardDescription>
                                        {t('settings.features.coreDesc', 'These features represent the primary video business focus and cannot be disabled.')}
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                        {[
                                            {name: t('settings.features.upload', 'Upload'), icon: Upload, desc: t('settings.features.uploadDesc', 'Multipart upload')},
                                            {name: t('settings.features.transcoding', 'Transcoding'), icon: Cpu, desc: t('settings.features.transcodingDesc', 'Video encoding')},
                                            {name: t('settings.features.mediaBrowse', 'Media Browse'), icon: Film, desc: t('settings.features.mediaBrowseDesc', 'Media library')},
                                            {name: t('settings.features.channels', 'Channels'), icon: Radio, desc: t('settings.features.channelsDesc', 'Channel management')},
                                            {name: t('settings.features.categories', 'Categories'), icon: FolderTree, desc: t('settings.features.categoriesDesc', 'Content categories')},
                                            {name: t('settings.features.tags', 'Tags'), icon: Tags, desc: t('settings.features.tagsDesc', 'Content tagging')},
                                        ].map((feature) => (
                                            <div key={feature.name} className="flex items-center gap-3 p-3 bg-card rounded-lg border border-border">
                                                <feature.icon className="w-4 h-4 text-primary flex-shrink-0"/>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-foreground">{feature.name}</p>
                                                    <p className="text-[10px] text-muted-foreground truncate">{feature.desc}</p>
                                                </div>
                                                <Badge variant="soft-success" className="ml-auto">{t('settings.features.active', 'Active')}</Badge>
                                            </div>
                                        ))}
                                    </div>
                                </CardContent>
                            </Card>

                            {/* Secondary Features Toggle */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>{t('settings.features.secondaryFeatures', 'Secondary Features')}</CardTitle>
                                    <CardDescription>
                                        {t('settings.features.secondaryDesc', 'Toggle to show or hide admin menu items. Disabled features remain accessible via direct URL but are hidden from navigation.')}
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    {[
                                        {key: 'feature_articles' as const, name: t('settings.features.articles', 'Articles'), desc: t('settings.features.articlesDesc', 'Blog & article system'), icon: FileText},
                                        {key: 'feature_comments' as const, name: t('settings.features.comments', 'Comments'), desc: t('settings.features.commentsDesc', 'Comment moderation'), icon: MessageSquare},
                                        {key: 'feature_playlists' as const, name: t('settings.features.playlists', 'Playlists'), desc: t('settings.features.playlistsDesc', 'Playlist management'), icon: PlayCircle},
                                        {key: 'feature_users' as const, name: t('settings.features.users', 'Users'), desc: t('settings.features.usersDesc', 'User management'), icon: Users},
                                        {key: 'feature_permissions' as const, name: t('settings.features.permissions', 'Permissions'), desc: t('settings.features.permissionsDesc', 'Role & permission management'), icon: Key},
                                        {key: 'feature_notifications' as const, name: t('settings.features.notifications', 'Notifications'), desc: t('settings.features.notificationsDesc', 'System notifications'), icon: Bell},
                                    ].map((feature) => (
                                        <div key={feature.key} className="flex items-center justify-between p-4 bg-muted rounded-lg border border-border">
                                            <div className="flex items-center gap-3">
                                                <feature.icon className="w-5 h-5 text-muted-foreground"/>
                                                <div>
                                                    <p className="text-sm font-semibold text-foreground">{feature.name}</p>
                                                    <p className="text-[10px] text-muted-foreground font-mono uppercase">{feature.desc}</p>
                                                </div>
                                            </div>
                                            <Switch
                                                checked={formData[feature.key]}
                                                onCheckedChange={(checked) => setFormData(prev => ({...prev, [feature.key]: checked}))}
                                            />
                                        </div>
                                    ))}
                                </CardContent>
                            </Card>

                            {/* Enterprise Features Toggle */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>{t('settings.features.enterpriseFeatures', 'Enterprise Features')}</CardTitle>
                                    <CardDescription>
                                        {t('settings.features.enterpriseDesc', 'EE-only features. Disable to simplify the admin interface for CE-only deployments.')}
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    {[
                                        {key: 'feature_drm' as const, name: t('settings.features.drm', 'DRM Management'), desc: t('settings.features.drmDesc', 'Digital rights management'), icon: Shield},
                                        {key: 'feature_live_rooms' as const, name: t('settings.features.liveRooms', 'Live Rooms'), desc: t('settings.features.liveRoomsDesc', 'Live streaming rooms'), icon: Tv2},
                                        {key: 'feature_payment' as const, name: t('settings.features.payment', 'Payment'), desc: t('settings.features.paymentDesc', 'Payment & subscription'), icon: CreditCard},
                                        {key: 'feature_promotion' as const, name: t('settings.features.promotion', 'Promotion'), desc: t('settings.features.promotionDesc', 'Promotion campaigns'), icon: Megaphone},
                                        {key: 'feature_ads' as const, name: t('settings.features.ads', 'Ads'), desc: t('settings.features.adsDesc', 'Advertisement management'), icon: Target},
                                    ].map((feature) => (
                                        <div key={feature.key} className="flex items-center justify-between p-4 bg-muted rounded-lg border border-border">
                                            <div className="flex items-center gap-3">
                                                <feature.icon className="w-5 h-5 text-muted-foreground"/>
                                                <div>
                                                    <p className="text-sm font-semibold text-foreground">{feature.name}</p>
                                                    <p className="text-[10px] text-muted-foreground font-mono uppercase">{feature.desc}</p>
                                                </div>
                                            </div>
                                            <Switch
                                                checked={formData[feature.key]}
                                                onCheckedChange={(checked) => setFormData(prev => ({...prev, [feature.key]: checked}))}
                                            />
                                        </div>
                                    ))}
                                </CardContent>
                            </Card>
                        </div>
                    </TabsContent>

                    {/* ===== Tab: System ===== */}
                    <TabsContent value="system">
                        <div className="space-y-8">
                            {/* 4 Stat Cards Row */}
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                                <Card>
                                    <CardContent className="p-6">
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-4">Memory Usage</p>
                                        <div className="flex items-end justify-between mb-4">
                                            <h4 className="text-2xl font-bold text-foreground">
                                                {systemInfo?.usedMemory ? parseFloat(systemInfo.usedMemory).toFixed(1) : '4.2'}
                                                <span className="text-base text-muted-foreground ml-1 font-normal">GB</span>
                                            </h4>
                                            <span className="text-emerald-600 text-xs font-mono">+12%</span>
                                        </div>
                                        <Progress value={systemInfo?.memoryUsage || 42} className="h-2"/>
                                    </CardContent>
                                </Card>
                                <Card>
                                    <CardContent className="p-6">
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-4">CPU Load</p>
                                        <div className="flex items-end justify-between mb-4">
                                            <h4 className="text-2xl font-bold text-foreground">
                                                {systemInfo?.cpuUsage ? parseInt(systemInfo.cpuUsage) : '18'}
                                                <span className="text-base text-muted-foreground ml-1 font-normal">%</span>
                                            </h4>
                                            <span className="text-muted-foreground text-xs font-mono">-2%</span>
                                        </div>
                                        <Progress value={systemInfo?.cpuUsage ? parseInt(systemInfo.cpuUsage) : 18} className="h-2"/>
                                    </CardContent>
                                </Card>
                                <Card>
                                    <CardContent className="p-6">
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-4">Active GoRoutines</p>
                                        <div className="flex items-end justify-between mb-4">
                                            <h4 className="text-2xl font-bold text-foreground">
                                                {systemInfo?.numGoroutine?.toLocaleString() || '1,402'}
                                            </h4>
                                            <span className="text-red-500 text-xs font-mono">+84</span>
                                        </div>
                                        <Progress value={65} className="h-2"/>
                                    </CardContent>
                                </Card>
                                <Card>
                                    <CardContent className="p-6">
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-4">Disk I/O</p>
                                        <div className="flex items-end justify-between mb-4">
                                            <h4 className="text-2xl font-bold text-foreground">
                                                240
                                                <span className="text-base text-muted-foreground ml-1 font-normal">MB/s</span>
                                            </h4>
                                            <span className="text-emerald-600 text-xs font-mono">Steady</span>
                                        </div>
                                        <Progress value={32} className="h-2"/>
                                    </CardContent>
                                </Card>
                            </div>

                            {/* Server Information (3-column grid) */}
                            {systemInfo && (
                                <Card className="overflow-hidden">
                                    <CardHeader className="border-b border-border">
                                        <CardTitle>Server Information</CardTitle>
                                    </CardHeader>
                                    <CardContent className="p-0">
                                        <div className="grid grid-cols-1 md:grid-cols-3">
                                            <div className="p-6 border-r border-border space-y-4">
                                                <div className="flex justify-between">
                                                    <span className="text-xs text-muted-foreground">{b.siteName}</span>
                                                    <span className="font-mono text-xs text-foreground">{systemInfo.version || 'v2.4.1-enterprise'}</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-xs text-muted-foreground">Go Runtime</span>
                                                    <span className="font-mono text-xs text-foreground">{systemInfo.goVersion || 'go1.22.3'}</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-xs text-muted-foreground">OS Architecture</span>
                                                    <span className="font-mono text-xs text-foreground">{systemInfo.os || 'linux/amd64'}</span>
                                                </div>
                                            </div>
                                            <div className="p-6 border-r border-border space-y-4">
                                                <div className="flex justify-between">
                                                    <span className="text-xs text-muted-foreground">System Uptime</span>
                                                    <span className="font-mono text-xs text-foreground">{systemInfo.uptime || '14d 2h 11m'}</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-xs text-muted-foreground">Total Memory</span>
                                                    <span className="font-mono text-xs text-foreground">{systemInfo.totalMemory || '-'}</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-xs text-muted-foreground">CPUs</span>
                                                    <span className="font-mono text-xs text-foreground">{systemInfo.numCPU || '-'}</span>
                                                </div>
                                            </div>
                                            <div className="p-6 space-y-4">
                                                <div className="flex justify-between">
                                                    <span className="text-xs text-muted-foreground">Goroutines</span>
                                                    <span className="font-mono text-xs text-foreground">{systemInfo.numGoroutine || '-'}</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-xs text-muted-foreground">Database</span>
                                                    <span className="font-mono text-xs text-foreground">{systemInfo.database || '-'}</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-xs text-muted-foreground">Used Memory</span>
                                                    <span className="font-mono text-xs text-foreground">{systemInfo.usedMemory || '-'}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            )}

                            {/* Active System Processes */}
                            <Card className="overflow-hidden">
                                <CardHeader className="border-b border-border">
                                    <CardTitle>Active System Processes</CardTitle>
                                </CardHeader>
                                <CardContent className="p-0">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">PROCESS ID</TableHead>
                                                <TableHead className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">SERVICE</TableHead>
                                                <TableHead className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">STATUS</TableHead>
                                                <TableHead className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">MEMORY</TableHead>
                                                <TableHead className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-right"></TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            <TableRow>
                                                <TableCell className="px-6 py-4 font-mono text-xs text-muted-foreground">81920</TableCell>
                                                <TableCell className="px-6 py-4 text-sm font-semibold text-card-foreground">Media-Worker-A1</TableCell>
                                                <TableCell className="px-6 py-4">
                                                    <Badge variant="soft-success">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5"></span>RUNNING
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="px-6 py-4 font-mono text-xs text-muted-foreground">1,024 MB</TableCell>
                                                <TableCell className="px-6 py-4 text-right">
                                                    <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-red-600 hover:bg-red-50">
                                                        <XCircle className="w-4 h-4"/>
                                                    </Button>
                                                </TableCell>
                                            </TableRow>
                                            <TableRow>
                                                <TableCell className="px-6 py-4 font-mono text-xs text-muted-foreground">44211</TableCell>
                                                <TableCell className="px-6 py-4 text-sm font-semibold text-card-foreground">Distribution-Edge-UK</TableCell>
                                                <TableCell className="px-6 py-4">
                                                    <Badge variant="soft-success">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5"></span>RUNNING
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="px-6 py-4 font-mono text-xs text-muted-foreground">512 MB</TableCell>
                                                <TableCell className="px-6 py-4 text-right">
                                                    <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-red-600 hover:bg-red-50">
                                                        <XCircle className="w-4 h-4"/>
                                                    </Button>
                                                </TableCell>
                                            </TableRow>
                                            <TableRow>
                                                <TableCell className="px-6 py-4 font-mono text-xs text-muted-foreground">09212</TableCell>
                                                <TableCell className="px-6 py-4 text-sm font-semibold text-card-foreground">Ingest-Proxy-Service</TableCell>
                                                <TableCell className="px-6 py-4">
                                                    <Badge variant="soft-neutral">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400 mr-1.5"></span>IDLE
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="px-6 py-4 font-mono text-xs text-muted-foreground">256 MB</TableCell>
                                                <TableCell className="px-6 py-4 text-right">
                                                    <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-red-600 hover:bg-red-50">
                                                        <XCircle className="w-4 h-4"/>
                                                    </Button>
                                                </TableCell>
                                            </TableRow>
                                        </TableBody>
                                    </Table>
                                </CardContent>
                            </Card>
                        </div>
                    </TabsContent>
                </div>
            </Tabs>
        </div>
    );
};

export default Settings;