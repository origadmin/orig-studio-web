import React, {useState, useCallback} from 'react';
import {Upload, Pause, Play, X, CheckCircle, AlertCircle, Loader2, FileVideo, Image as ImageIcon, Music, Trash2, ExternalLink, Edit3, Plus, Clock3} from 'lucide-react';
import {Link} from '@tanstack/react-router';
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover';
import {Separator} from '@/components/ui/separator';
import {useUploadState} from '@/contexts/UploadContext';
import {useTranslation} from 'react-i18next';
import {formatFileSize} from '@/lib/format';
import {cn} from '@/lib/utils';
import {useAuth} from '@/hooks/useAuth';

const getFileIcon = (type: string) => {
    if (type.startsWith('video/')) return FileVideo;
    if (type.startsWith('image/')) return ImageIcon;
    if (type.startsWith('audio/')) return Music;
    return FileVideo;
};

const getStatusText = (status: string, t: ReturnType<typeof useTranslation>['t']) => {
    switch (status) {
        case 'waiting': return t('upload.statusWaiting', '等待中');
        case 'initiating': return t('upload.statusInitiating', '初始化中');
        case 'uploading': return t('upload.statusUploading', '上传中');
        case 'paused': return t('upload.statusPaused', '已暂停');
        case 'completing': return t('upload.statusCompleting', '处理中');
        case 'success': return t('upload.statusSuccess', '上传成功');
        // BUG-472 / G1: bytes landed, transcoding in flight — a distinct phase
        // between "uploaded" and "playable". Bundled default keeps i18n gate green.
        case 'processing': return t('upload.statusProcessing', '转码处理中');
        case 'review_pending': return t('upload.statusReviewPending', '待审核');
        case 'ready': return t('upload.statusReady', '可播放');
        case 'error': return t('upload.statusError', '上传失败');
        case 'aborted': return t('upload.statusAborted', '已取消');
        default: return status;
    }
};

interface UploadCenterProps {
    onNewUpload?: () => void;
}

const UploadCenter: React.FC<UploadCenterProps> = ({onNewUpload}) => {
    const {t} = useTranslation();
    const [open, setOpen] = useState(false);
    const {tasks, activeCount, pauseTask, resumeTask, removeTask, clearCompleted, openDialog, recheckTasks} = useUploadState();
    const {user} = useAuth();

    const hasTasks = tasks.length > 0;
    // BUG-472: show the full task list, not a silent slice(0, 5). The popover
    // scrolls (max-h below), so no task is hidden just because there are many.
    const visibleTasks = tasks;
    const hasCompleted = tasks.some(t => ['success', 'aborted', 'error'].includes(t.status));

    const handleNewUpload = useCallback(() => {
        setOpen(false);
        if (onNewUpload) {
            onNewUpload();
        } else {
            openDialog();
        }
    }, [onNewUpload, openDialog]);

    const handleOpenChange = useCallback((next: boolean) => {
        setOpen(next);
        // Recheck on panel open so a manual review approved while the tab was
        // idle (past the 180s poll window) is reflected immediately.
        if (next) void recheckTasks();
    }, [recheckTasks]);

    const triggerButton = (
        <button
            className="relative p-2 rounded-full hover:bg-accent transition-colors text-muted-foreground hover:text-foreground"
            title={hasTasks ? t('upload.uploadCenter', '上传任务') : t('nav.uploadVideo', '上传视频')}
        >
            <Upload size={18}/>
            {activeCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] bg-blue-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1 shadow-sm">
                    {activeCount > 9 ? '9+' : activeCount}
                </span>
            )}
        </button>
    );

    // BUG-472: the status panel is now always rendered. With no tasks it shows
    // an explicit empty state plus the same "new upload" entry — the icon click
    // never silently skips the status layer and jumps straight to the dialog.
    const taskList = (
        <PopoverContent className="w-80 p-0 shadow-lg rounded-xl overflow-hidden border border-border/60" align="end" sideOffset={8}>
            <div className="flex items-center justify-between px-4 py-2.5 border-b">
                <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-sm text-foreground">{t('upload.uploadCenter', '上传任务')}</h3>
                    {activeCount > 0 && (
                        <span className="bg-blue-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                            {activeCount}
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-1">
                    {hasCompleted && (
                        <button
                            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground font-medium transition-colors px-2 py-1 rounded-md hover:bg-accent"
                            onClick={clearCompleted}
                            title={t('upload.clearCompleted', '清除已完成')}
                        >
                            <Trash2 className="w-3.5 h-3.5"/>
                            <span>{t('upload.clear', '清除')}</span>
                        </button>
                    )}
                </div>
            </div>
            <div className="max-h-[320px] overflow-y-auto overflow-x-hidden w-full">
                {!hasTasks && (
                    <div className="px-4 py-8 text-center">
                        <Upload className="w-7 h-7 mx-auto mb-2 text-muted-foreground opacity-60"/>
                        <p className="text-sm font-medium text-foreground">{t('upload.emptyTasks', '暂无上传任务')}</p>
                        <p className="text-[11px] text-muted-foreground mt-1">{t('upload.emptyTasksHint', '点击「新上传」开始上传视频')}</p>
                    </div>
                )}
                <div className="w-full">
                    {visibleTasks.map((task) => {
                        const IconComponent = getFileIcon(task.file.type);
                        const isActive = ['waiting', 'initiating', 'uploading', 'completing', 'processing'].includes(task.status);
                        const isPaused = task.status === 'paused';
                        // BUG-472 revisit: manual review is a distinct stable
                        // waiting state — amber clock, not a spinner, not success.
                        const isReviewPending = task.status === 'review_pending';
                        const isSuccess = task.status === 'success' || task.status === 'ready';
                        const isError = task.status === 'error';

                        return (
                            <div
                                key={task.id}
                                className="px-4 py-3 border-b border-border/30 last:border-b-0 group hover:bg-accent/30 transition-colors"
                            >
                                <div className="flex items-start gap-3">
                                    <div className={cn(
                                        "shrink-0 w-8 h-8 rounded-lg flex items-center justify-center",
                                        isError ? 'bg-red-500/10 text-red-500' :
                                        isSuccess ? 'bg-emerald-500/10 text-emerald-500' :
                                        isReviewPending ? 'bg-amber-500/10 text-amber-500' :
                                        isActive ? 'bg-blue-500/10 text-blue-500' :
                                        'bg-muted text-muted-foreground'
                                    )}>
                                        {isSuccess ? (
                                            <CheckCircle className="w-4 h-4"/>
                                        ) : isError ? (
                                            <AlertCircle className="w-4 h-4"/>
                                        ) : isReviewPending ? (
                                            <Clock3 className="w-4 h-4"/>
                                        ) : isActive ? (
                                            <Loader2 className="w-4 h-4 animate-spin"/>
                                        ) : (
                                            <IconComponent className="w-4 h-4"/>
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0 overflow-hidden">
                                        <p className="text-sm font-medium text-foreground truncate leading-tight">
                                            {task.title || task.file.name}
                                        </p>
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className="text-[11px] text-muted-foreground">
                                                {formatFileSize(task.file.size)}
                                            </span>
                                            {task.speed && isActive && (
                                                <>
                                                    <span className="text-[11px] text-muted-foreground">•</span>
                                                    <span className="text-[11px] text-muted-foreground font-mono">
                                                        {formatFileSize(task.speed)}/s
                                                    </span>
                                                </>
                                            )}
                                        </div>
                                        {isActive && (
                                            <div className="mt-2">
                                                <div className="h-1 bg-muted rounded-full overflow-hidden">
                                                    <div
                                                        className="h-full bg-blue-500 transition-all duration-300"
                                                        style={{width: `${task.progress}%`}}
                                                    />
                                                </div>
                                                <div className="flex justify-between mt-1">
                                                    <span className="text-[10px] text-muted-foreground">
                                                        {getStatusText(task.status, t)}
                                                    </span>
                                                    <span className="text-[10px] text-muted-foreground font-mono">
                                                        {task.progress}%
                                                    </span>
                                                </div>
                                            </div>
                                        )}
                                        {!isActive && (
                                            <p className={cn(
                                                "text-[11px] mt-1 font-medium",
                                                isSuccess && 'text-emerald-600 dark:text-emerald-400',
                                                isError && 'text-red-600 dark:text-red-400',
                                                isReviewPending && 'text-amber-600 dark:text-amber-400',
                                                isPaused && 'text-amber-600 dark:text-amber-400',
                                                task.status === 'aborted' && 'text-muted-foreground'
                                            )}>
                                                {getStatusText(task.status, t)}
                                                {task.error && `: ${task.error}`}
                                            </p>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                        {isSuccess && task.shortToken && (
                                            <Link
                                                to="/media/$shortToken/edit"
                                                params={{shortToken: task.shortToken}}
                                                onClick={() => setOpen(false)}
                                                className={cn(
                                                    "w-7 h-7 rounded-full flex items-center justify-center transition-colors",
                                                    "text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                                                )}
                                                title={t('common.edit', '编辑')}
                                            >
                                                <Edit3 className="w-3.5 h-3.5"/>
                                            </Link>
                                        )}
                                        {/* BUG-472: processing (transcode) and review_pending (admin
                                            approval) are server-side — no pause/resume control. */}
                                        {(isPaused || ['waiting', 'initiating', 'uploading'].includes(task.status)) && (
                                            <button
                                                className={cn(
                                                    "w-7 h-7 rounded-full flex items-center justify-center transition-colors",
                                                    "text-muted-foreground hover:text-foreground hover:bg-accent"
                                                )}
                                                onClick={() => isPaused ? resumeTask(task.id) : pauseTask(task.id)}
                                                title={isPaused ? t('common.resume', '继续') : t('common.pause', '暂停')}
                                            >
                                                {isPaused ? <Play className="w-3.5 h-3.5 ml-0.5"/> : <Pause className="w-3.5 h-3.5"/>}
                                            </button>
                                        )}
                                        <button
                                            className="w-7 h-7 rounded-full flex items-center justify-center transition-colors text-muted-foreground hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 opacity-0 group-hover:opacity-100"
                                            onClick={() => removeTask(task.id)}
                                            title={t('common.remove', '移除')}
                                        >
                                            <X className="w-3.5 h-3.5"/>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
            <Separator/>
            <div className="p-2 flex gap-1">
                <button
                    onClick={handleNewUpload}
                    className="flex-1 flex items-center justify-center gap-1.5 text-sm font-medium text-primary hover:text-primary/80 py-1.5 rounded-lg hover:bg-accent/50 transition-colors"
                >
                    <Plus className="w-4 h-4"/>
                    {t('upload.newUpload', '新上传')}
                </button>
                <Link
                    to="/$handle"
                    params={{handle: user?.username ? '@' + user.username : '@me'}}
                    search={{tab: 'videos'}}
                    className="flex items-center justify-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground py-1.5 px-3 rounded-lg hover:bg-accent/50 transition-colors"
                    onClick={() => setOpen(false)}
                >
                    {t('upload.myVideos', '我的视频')}
                    <ExternalLink className="w-3.5 h-3.5"/>
                </Link>
            </div>
        </PopoverContent>
    );

    // BUG-472: one render path for both empty and populated states. The status
    // popover is always present; no early return that bypasses the status layer.
    return (
        <Popover open={open} onOpenChange={handleOpenChange}>
            <PopoverTrigger asChild>
                {triggerButton}
            </PopoverTrigger>
            {taskList}
        </Popover>
    );
};

export default UploadCenter;
