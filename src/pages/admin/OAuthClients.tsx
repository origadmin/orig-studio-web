/**
 * BUG-493/503/504 + REV-B B4 (BUG-509): OAuth connection and authorization
 * management (admin). The built-in hub public client requires zero Client
 * configuration; generic third-party CRUD remains a platform capability but
 * is never a prerequisite for hub authorization. All dialogs use DS primitives
 * (BUG-321/363/367/501 geometry guard).
 */
import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {SettingsPageHeader, SettingsTabsNav} from './SettingsShell';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Label} from '@/components/ui/label';
import {Badge} from '@/components/ui/badge';
import {Checkbox} from '@/components/ui/checkbox';
import {
    Dialog, DialogContent, DialogHeader, DialogBody, DialogFooter, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import {toast} from 'sonner';
import {oauthApi, type OAuthClient} from '@/lib/api/oauth';

const ALL_SCOPES = ['media.upload', 'media.read'];
const DEFAULT_URIS = 'http://127.0.0.1:/oauth/callback';
const HUB_CLIENT_ID = 'orighub-desktop';

// BUG-504 C1: client-side ID generator mirrors the server's hub-<24 hex>.
function makeClientId(): string {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return 'hub-' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function copyText(text: string, message: string) {
    try {
        await navigator.clipboard.writeText(text);
        toast.success(message);
    } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) toast.success(message);
        else toast.error('复制失败，请手动选中复制');
    }
}

export default function OAuthClients() {
    const {t} = useTranslation();
    const qc = useQueryClient();
    const refresh = () => qc.invalidateQueries({queryKey: ['oauth-clients']});

    const [open, setOpen] = useState(false);
    const [editing, setEditing] = useState<OAuthClient | null>(null);
    const [clientId, setClientId] = useState('');
    const [name, setName] = useState('');
    const [uris, setUris] = useState(DEFAULT_URIS);
    const [scopes, setScopes] = useState<string[]>(['media.upload']);

    const {data, isLoading} = useQuery({
        queryKey: ['oauth-clients'], // BUG-368: dedicated prefix, no sharing
        queryFn: () => oauthApi.listClients(),
    });
    const clients = data?.clients || [];

    // REV-B B4: read-only view of the code-authoritative built-in hub client.
    const hubClient = clients.find((c: OAuthClient) => c.client_id === HUB_CLIENT_ID);
    const otherClients = clients.filter((c: OAuthClient) => c.client_id !== HUB_CLIENT_ID);

    const payload = () => ({
        name,
        redirect_uris: uris.split('\n').map((s) => s.trim()).filter(Boolean),
        scopes,
    });

    const save = useMutation({
        mutationFn: () => editing
            ? oauthApi.updateClient(editing.client_id, payload())
            : oauthApi.registerClient({...payload(), ...(clientId.trim() ? {client_id: clientId.trim()} : {})}),
        onSuccess: () => {
            toast.success(editing ? '客户端已更新' : '客户端已注册');
            setOpen(false);
            refresh();
        },
        onError: (e: Error) => toast.error(e.message || '保存失败'),
    });

    const toggle = useMutation({
        mutationFn: (clientId: string) => oauthApi.toggleClient(clientId),
        onSuccess: (c) => {
            toast.success(c.enabled ? '客户端已启用' : '客户端已停用');
            refresh();
        },
        onError: (e: Error) => toast.error(e.message || '状态切换失败'),
    });

    const remove = useMutation({
        mutationFn: (clientId: string) => oauthApi.deleteClient(clientId),
        onSuccess: () => {
            toast.success('客户端已删除');
            refresh();
        },
        onError: (e: Error) => toast.error(e.message || '删除失败'),
    });

    const openCreate = () => {
        setEditing(null);
        setClientId('');
        setName('');
        setUris(DEFAULT_URIS);
        setScopes(['media.upload']);
        setOpen(true);
    };

    const openEdit = (c: OAuthClient) => {
        setEditing(c);
        setClientId(c.client_id);
        setName(c.name);
        setUris(c.redirect_uris.join('\n'));
        setScopes([...c.scopes]);
        setOpen(true);
    };

    const toggleScope = (s: string) => setScopes((prev) => prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]);

    return (
        <div className="p-8">
            {/* BUG-502: same page shell and 9-item TAB bar as /admin/settings */}
            <SettingsPageHeader
                title="OAuth 连接与授权管理"
                description="orig-hub 内置客户端免配置授权登录；通用第三方客户端管理在下方"
                currentCrumb={t('admin.oauthClients', 'OAuth 客户端')}
            />
            <SettingsTabsNav active="oauth"/>

            <div className="mt-6">
                {/* REV-B B4 + BUG-509: single card with hub connection first and
                    generic third-party clients as a secondary section. No
                    placeholder authorize URL, no Client ID input. */}
                <Card data-testid="oauth-hub-connection-card">
                    <CardHeader>
                        <CardTitle>orig-hub 连接</CardTitle>
                        <CardDescription>无需填写任何 Client ID 或 Secret：在 orig-hub 设置页填写本服务地址后点击「连接」，在浏览器完成授权登录即可上传媒体；管理员可在此停用或启用内置连接（身份/白名单只读，停用即时阻断已发 token）</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="flex items-center justify-between gap-3 text-sm min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="font-medium">内置客户端</span>
                                <code className="truncate" data-testid="oauth-hub-client-id">{HUB_CLIENT_ID}</code>
                                <Badge variant="outline">只读</Badge>
                                <Badge variant={hubClient?.enabled === false ? 'secondary' : 'default'} data-testid="oauth-hub-status">
                                    {hubClient?.enabled === false ? '停用' : '已启用'}
                                </Badge>
                            </div>
                            {/* BUG-512: admin can disable/re-enable the built-in hub connection. */}
                            <Button variant="outline" size="sm" className="flex-shrink-0"
                                    onClick={() => toggle.mutate(HUB_CLIENT_ID)}
                                    disabled={toggle.isPending || isLoading}
                                    data-testid="oauth-hub-toggle">
                                {hubClient?.enabled === false ? '启用连接' : '停用连接'}
                            </Button>
                        </div>
                        <div className="flex flex-wrap gap-1">
                            {(hubClient?.scopes || ALL_SCOPES).map((s) => <Badge key={s} variant="secondary" className="text-xs">{s}</Badge>)}
                        </div>
                        <div className="flex flex-wrap gap-1">
                            {(hubClient?.redirect_uris || [DEFAULT_URIS]).map((u) => <Badge key={u} variant="outline" className="text-xs break-all">{u}</Badge>)}
                        </div>
                    </CardContent>

                    {/* BUG-503 L1/L2 + REV-B B4: generic third-party clients as a
                        secondary section inside the same card, not a hub prerequisite. */}
                    <div className="border-t px-6 py-5 space-y-3" data-testid="oauth-generic-clients-section">
                        <div className="flex items-center justify-between gap-3">
                            <div>
                                <CardTitle>通用第三方客户端</CardTitle>
                                <CardDescription>管理其他第三方应用的回调白名单、权限范围与启用状态；orig-hub 无需在此注册</CardDescription>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                                <Badge variant="outline" data-testid="oauth-client-count">{otherClients.length}</Badge>
                                <Button variant="outline" size="sm" onClick={openCreate} data-testid="oauth-create-button">注册客户端</Button>
                            </div>
                        </div>
                        {isLoading ? <p className="text-sm text-muted-foreground">加载中…</p> : otherClients.length === 0 ? (
                            <div className="flex items-center justify-between rounded-md border border-dashed p-4" data-testid="oauth-empty-state">
                                <p className="text-sm text-muted-foreground">尚无其他第三方客户端；orig-hub 使用内置客户端，无需注册即可连接</p>
                            </div>
                        ) : (
                            <ul className="space-y-3" data-testid="oauth-client-list">
                                {otherClients.map((c: OAuthClient) => (
                                    <li key={c.client_id} className="rounded-md border p-3 space-y-2" data-testid="oauth-client-row">
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span className="font-medium truncate">{c.name}</span>
                                                <Badge variant={c.enabled ? 'default' : 'secondary'} data-testid="oauth-client-status">
                                                    {c.enabled ? '启用' : '停用'}
                                                </Badge>
                                            </div>
                                            {/* BUG-504 C4: real lifecycle actions */}
                                            <div className="flex items-center gap-2 flex-shrink-0">
                                                <Button variant="outline" size="sm" onClick={() => openEdit(c)} data-testid="oauth-edit-client">编辑</Button>
                                                <Button variant="outline" size="sm" onClick={() => toggle.mutate(c.client_id)}
                                                        disabled={toggle.isPending} data-testid="oauth-toggle-client">
                                                    {c.enabled ? '停用' : '启用'}
                                                </Button>
                                                <Button variant="ghost" size="sm" onClick={() => remove.mutate(c.client_id)}
                                                        disabled={remove.isPending} data-testid="oauth-delete-client">删除</Button>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 text-xs text-muted-foreground min-w-0">
                                            <code className="truncate" data-testid="oauth-client-id">{c.client_id}</code>
                                            <Button variant="ghost" size="sm" className="h-6 px-2 text-xs"
                                                    onClick={() => copyText(c.client_id, 'Client ID 已复制')}
                                                    data-testid="oauth-copy-id">复制 ID</Button>
                                        </div>
                                        <div className="flex flex-wrap gap-1">
                                            {c.redirect_uris.map((u) => <Badge key={u} variant="outline" className="text-xs break-all">{u}</Badge>)}
                                        </div>
                                        <div className="flex flex-wrap gap-1">
                                            {c.scopes.map((s) => <Badge key={s} variant="secondary" className="text-xs">{s}</Badge>)}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </Card>
            </div>

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{editing ? '编辑 OAuth 客户端' : '注册 OAuth 客户端'}</DialogTitle>
                        <DialogDescription>配置第三方应用的标识、回调白名单与权限范围</DialogDescription>
                    </DialogHeader>
                    <DialogBody className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="client-id">Client ID（留空自动生成）</Label>
                            <div className="flex gap-2">
                                <Input id="client-id" value={clientId} readOnly={!!editing}
                                       onChange={(e) => setClientId(e.target.value)} placeholder="留空生成 hub-*"
                                       data-testid="oauth-client-id-input"/>
                                {!editing && <Button type="button" variant="outline" onClick={() => setClientId(makeClientId())}
                                                     data-testid="oauth-generate-id">生成</Button>}
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="client-name">名称</Label>
                            <Input id="client-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="orig-hub"
                                   data-testid="oauth-name-input"/>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="redirect-uris">回调地址白名单（每行一个；回环主机可动态端口，其余须精确 https）</Label>
                            <Textarea id="redirect-uris" rows={3} value={uris} onChange={(e) => setUris(e.target.value)}
                                      data-testid="oauth-uris-input"/>
                        </div>
                        <div className="space-y-2">
                            <Label>权限范围</Label>
                            {ALL_SCOPES.map((s) => (
                                <label key={s} className="flex items-center gap-2 text-sm">
                                    <Checkbox checked={scopes.includes(s)} onCheckedChange={() => toggleScope(s)} />
                                    {s}
                                </label>
                            ))}
                        </div>
                    </DialogBody>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setOpen(false)}>取消</Button>
                        <Button onClick={() => save.mutate()} disabled={save.isPending || !name || scopes.length === 0}
                                data-testid="oauth-save-client">
                            {save.isPending ? '保存中…' : '保存'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
