/**
 * BUG-493: OAuth 2.0 authorization consent page.
 *
 * Opened by the third-party client (orig-hub) in the system browser at
 * /oauth/authorize?client_id=...&redirect_uri=...&code_challenge=...&scope=...
 * EE's JWT lives in localStorage, so this SPA page reads it and calls the
 * guarded /consent endpoint to issue a single-use code, then navigates back to
 * the (whitelisted) loopback redirect_uri.
 */
import {useEffect, useState} from 'react';
import {useNavigate} from '@tanstack/react-router';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle} from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';
import {getAccessToken} from '@/lib/request';
import {safeNavigate} from '@/lib/navigation';
import {useBranding} from '@/hooks/useBranding';
import {oauthApi, type AuthorizeParams} from '@/lib/api/oauth';

const SCOPE_LABELS: Record<string, string> = {
    'media.upload': '上传媒体',
    'media.read': '读取媒体',
};

type ViewState = 'checking' | 'login-required' | 'ready' | 'error' | 'approved' | 'denied';

export default function Consent() {
    const navigate = useNavigate();
    const brand = useBranding();
    const [state, setState] = useState<ViewState>('checking');
    const [params, setParams] = useState<AuthorizeParams | null>(null);
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        const q = new URLSearchParams(window.location.search);
        const p: AuthorizeParams = {
            client_id: q.get('client_id') || '',
            redirect_uri: q.get('redirect_uri') || '',
            code_challenge: q.get('code_challenge') || '',
            code_challenge_method: q.get('code_challenge_method') || 'S256',
            scope: q.get('scope') || '',
            state: q.get('state') || '',
        };
        setParams(p);
        if (!getAccessToken()) {
            setState('login-required');
            return;
        }
        oauthApi.authorize(p).then(() => setState('ready')).catch((e) => {
            setError(e?.message || '授权请求无效');
            setState('error');
        });
    }, []);

    const goLogin = () => {
        const target = '/auth/signin?redirect=' + encodeURIComponent(window.location.pathname + window.location.search);
        safeNavigate(target);
    };

    const redirectWith = (suffix: string) => {
        if (!params) return;
        const sep = params.redirect_uri?.includes('?') ? '&' : '?';
        const statePart = params.state ? '&state=' + encodeURIComponent(params.state) : '';
        safeNavigate(params.redirect_uri + sep + suffix + statePart);
    };

    const approve = async () => {
        if (!params) return;
        setSubmitting(true);
        try {
            const res = await oauthApi.consent({
                client_id: params.client_id,
                redirect_uri: params.redirect_uri,
                code_challenge: params.code_challenge,
                scope: (params.scope || '').split(/\s+/).filter(Boolean),
                state: params.state,
            });
            setState('approved');
            // REV-B B3 (BUG-508): backend /consent is the sole constructor of
            // the loopback redirect (single code + state). Appending again here
            // duplicated both query parameters on the hub callback.
            safeNavigate(res.redirect_uri);
        } catch (e) {
            setError((e as Error)?.message || '授权失败');
            setState('error');
            setSubmitting(false);
        }
    };

    const deny = () => {
        setState('denied');
        redirectWith('error=access_denied');
    };

    if (state === 'checking') {
        return <div className="flex min-h-screen items-center justify-center">正在校验授权请求…</div>;
    }
    if (state === 'login-required') {
        return (
            <div className="flex min-h-screen items-center justify-center p-4">
                <Card className="w-full max-w-md">
                    <CardHeader><CardTitle>需要登录</CardTitle><CardDescription>请先登录 {brand.siteName} 再授权第三方应用</CardDescription></CardHeader>
                    <CardFooter><Button className="w-full" onClick={goLogin}>前往登录</Button></CardFooter>
                </Card>
            </div>
        );
    }
    if (state === 'error') {
        return (
            <div className="flex min-h-screen items-center justify-center p-4">
                <Card className="w-full max-w-md">
                    <CardHeader><CardTitle>授权请求无效</CardTitle><CardDescription>{error}</CardDescription></CardHeader>
                    <CardFooter><Button variant="outline" className="w-full" onClick={() => navigate({to: '/'})}>返回首页</Button></CardFooter>
                </Card>
            </div>
        );
    }

    const scopes = (params?.scope || '').split(/\s+/).filter(Boolean);
    return (
        <div className="flex min-h-screen items-center justify-center p-4">
            <Card className="w-full max-w-md">
                <CardHeader>
                    <CardTitle>授权第三方应用</CardTitle>
                    <CardDescription>应用「{params?.client_id}」请求访问你的 {brand.siteName} 账户</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div>
                        <p className="mb-2 text-sm font-medium">将授予以下权限：</p>
                        <div className="flex flex-wrap gap-2">
                            {scopes.map((s) => <Badge key={s} variant="secondary">{SCOPE_LABELS[s] || s}</Badge>)}
                        </div>
                    </div>
                    <p className="text-xs text-muted-foreground">授权后不会把你的密码交给该应用。你可以随时在设置中撤销。</p>
                </CardContent>
                <CardFooter className="flex gap-3">
                    <Button variant="outline" className="flex-1" onClick={deny} disabled={submitting}>拒绝</Button>
                    <Button className="flex-1" onClick={approve} disabled={submitting}>{submitting ? '授权中…' : '同意授权'}</Button>
                </CardFooter>
            </Card>
        </div>
    );
}
