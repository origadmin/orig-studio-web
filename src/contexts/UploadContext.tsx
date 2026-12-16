import React, {createContext, useContext, useState, useCallback, useRef, useMemo, useEffect} from 'react';
import type {UploadTask, UploadStatus, UploadCallbacks} from '@/lib/upload';
import {startMultipartUpload, cancelUpload} from '@/lib/upload';
import {mediaApi, type Media} from '@/lib/api/media';
import {useQueryClient} from '@tanstack/react-query';

// I10 (UPLOAD_PIPELINE_CONSISTENCY_CONTRACT §7.2): persist task metadata+status
// so a refresh never silently drops the progress center's history. File objects
// are not serializable — an interrupted non-terminal task is restored as paused
// with an explicit hint; byte-level resume across a full page reload is not
// promised (session-scoped resume via listParts still works without reload).
const STORAGE_KEY = 'origstudio_uploads_v1';
// BUG-472 revisit: only LIVE-TRANSFER states need the (unsaved) File object and
// must become `paused` after refresh. Once bytes land (processing/review_pending/
// ready/success/error/aborted) the server owns the data — keep the status as-is so
// a focus/open recheck can resume visibility tracking (admin approval may come
// hours later, long after the bounded poll window closed).
const TRANSFER_STATUSES: UploadStatus[] = ['waiting', 'initiating', 'uploading', 'completing', 'paused'];

// BUG-472 / G1 (revisit): complete returned 200 but the media is not yet playable.
// The post-upload state is a THREE-way split that mirrors the backend (BUG-1365/1366):
//   - transcode in flight / not success yet  -> `processing`
//   - encoding=success but review=pending_review -> `review_pending` (admin must approve)
//   - encoding=success + review=reviewed + active + listable -> `ready`
//   - encoding failed or review rejected -> `error`
// A plain four-condition AND was WRONG: under the default `review_mode=manual`,
// normal users always land in pending_review, so `ready` was unreachable and the
// task spun until the poll window expired. Three-way mapping makes the manual
// path a first-class stable state instead of a silent dead-end.
const VISIBILITY_POLL_INTERVAL_MS = 3000;
const VISIBILITY_POLL_MAX_MS = 180000;

type PostUploadState = 'processing' | 'review_pending' | 'ready' | 'error';

function resolvePostUploadState(m: Media): PostUploadState {
    if (m.encoding_status === 'failed' || m.review_status === 'rejected') return 'error';
    // Transcode first: review_status is MATERIALIZED at complete time, so even
    // an admin upload carries reviewed/active while encoding is still pending.
    // Checking review first would mislabel every in-flight transcode as a review
    // wait (or as ready). Encoding must reach success before review is consulted.
    if (m.encoding_status !== 'success') return 'processing';
    if (m.review_status === 'reviewed' && m.state === 'active' && m.listable === true) return 'ready';
    // Encoded, but manual mode (default) holds it for admin approval. This is a
    // legitimate stable state, not a dead-end and not a transcode phase.
    if (m.review_status === 'pending_review' || m.review_status === '') return 'review_pending';
    return 'processing';
}

function loadPersistedTasks(): GlobalUploadTask[] {
    try {
        const raw = sessionStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return (parsed as GlobalUploadTask[]).map((t) => {
            if (!TRANSFER_STATUSES.includes(t.status)) return t; // bytes landed or settled — keep status
            return {
                ...t,
                status: 'paused' as UploadStatus,
                speed: undefined,
                error: t.error || '页面刷新后上传已中断，请移除后重新选择文件续传',
            };
        });
    } catch {
        return [];
    }
}

export interface GlobalUploadTask extends Omit<UploadTask, 'file'> {
    file: {
        name: string;
        size: number;
        type: string;
    };
    addedAt: number;
    shortToken?: string;
}

interface UploadContextValue {
    tasks: GlobalUploadTask[];
    activeCount: number;
    isDialogOpen: boolean;
    // DC-UPLOAD-CHANNEL-TIMING: no preset channel — upload is pure file intake.
    openDialog: () => void;
    closeDialog: () => void;
    addTask: (file: File, metadata?: Partial<Pick<UploadTask, 'title' | 'description' | 'categoryId' | 'tags' | 'channelId'>>) => string;
    pauseTask: (taskId: string) => void;
    resumeTask: (taskId: string) => void;
    cancelTask: (taskId: string) => void;
    removeTask: (taskId: string) => void;
    clearCompleted: () => void;
    recheckTasks: () => Promise<void>;
}

const UploadContext = createContext<UploadContextValue>({
    tasks: [],
    activeCount: 0,
    isDialogOpen: false,
    openDialog: () => {},
    closeDialog: () => {},
    addTask: () => '',
    pauseTask: () => {},
    resumeTask: () => {},
    cancelTask: () => {},
    removeTask: () => {},
    clearCompleted: () => {},
    recheckTasks: async () => {},
});

export const useUploadState = () => useContext(UploadContext);

export const UploadProvider: React.FC<{ children: React.ReactNode }> = ({children}) => {
    const queryClient = useQueryClient();
    const [tasks, setTasks] = useState<GlobalUploadTask[]>(loadPersistedTasks);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const fileMapRef = useRef<Map<string, File>>(new Map());
    const activeUploadsRef = useRef<Map<string, UploadTask>>(new Map());
    // BUG-473: an explicit pause aborts the in-flight fetch, and the engine's
    // catch handler asynchronously emits `aborted`. Without remembering the
    // user's intent, that late callback overwrites `paused`, so the resume
    // button never renders and a large upload can never be continued.
    const pausedByUserRef = useRef<Set<string>>(new Set());
    const tasksRef = useRef<GlobalUploadTask[]>(tasks);
    useEffect(() => { tasksRef.current = tasks; }, [tasks]);

    const openDialog = useCallback(() => setIsDialogOpen(true), []);
    const closeDialog = useCallback(() => setIsDialogOpen(false), []);

    const updateTask = useCallback((id: string, updates: Partial<GlobalUploadTask>) => {
        setTasks(prev => prev.map(t => t.id === id ? {...t, ...updates} : t));
    }, []);

    // BUG-472 / G1: one success path for first-upload and resume. complete 200
    // means bytes landed, NOT that the media is playable — the task enters
    // `processing` and only flips to `ready` when the four-condition gate opens.
    // Single source of truth: both onSuccess callbacks delegate here.
    const handleUploadSuccess = useCallback((taskId: string, media?: {short_token?: string; id?: string}) => {
        updateTask(taskId, {
            status: 'processing',
            progress: 100,
            completedAt: Date.now(),
            shortToken: media?.short_token,
        });
        activeUploadsRef.current.delete(taskId);
        fileMapRef.current.delete(taskId);
        queryClient.invalidateQueries({queryKey: ['media', 'list']});
        queryClient.invalidateQueries({queryKey: ['channels', 'me']});

        const token = media?.short_token;
        if (!token) {
            // BUG-473: never leave a completed upload silently stuck in
            // `processing`. Missing media identity is an explicit, actionable
            // terminal state — not a "will resolve later" limbo.
            updateTask(taskId, {
                status: 'error',
                error: '上传已完成但未取到媒体标识，请刷新页面后在进度中心重试或联系管理员',
            });
            return;
        }

        const started = Date.now();
        const poll = async () => {
            if (Date.now() - started > VISIBILITY_POLL_MAX_MS) return; // bounded; stays `processing`
            try {
                const detail = await mediaApi.get(token);
                const state = resolvePostUploadState(detail);
                if (state === 'ready') {
                    updateTask(taskId, {status: 'ready', error: undefined});
                    queryClient.invalidateQueries({queryKey: ['media', 'list']});
                    return; // settled — no more polling
                }
                if (state === 'review_pending') {
                    // manual review is async and may take hours — the 180s window
                    // cannot cover it. Settle here; a focus/open recheck resumes.
                    updateTask(taskId, {status: 'review_pending', error: undefined});
                    queryClient.invalidateQueries({queryKey: ['media', 'list']});
                    return;
                }
                if (state === 'error') {
                    updateTask(taskId, {status: 'error', error: 'Media unavailable (transcode failed or rejected)'});
                    return;
                }
            } catch {
                // transient — keep polling; expected while transcode starts up.
            }
            window.setTimeout(() => { void poll(); }, VISIBILITY_POLL_INTERVAL_MS);
        };
        window.setTimeout(() => { void poll(); }, VISIBILITY_POLL_INTERVAL_MS);
    }, [updateTask, queryClient]);

    const addTask = useCallback((file: File, metadata?: Partial<Pick<UploadTask, 'title' | 'description' | 'categoryId' | 'tags' | 'channelId'>>) => {
        const id = Math.random().toString(36).substr(2, 9);
        const addedAt = Date.now();

        fileMapRef.current.set(id, file);

        const newTask: GlobalUploadTask = {
            id,
            file: {
                name: file.name,
                size: file.size,
                type: file.type,
            },
            progress: 0,
            status: 'waiting',
            parts: [],
            addedAt,
            ...metadata,
        };

        setTasks(prev => [newTask, ...prev]);

        const callbacks: UploadCallbacks = {
            onProgress: (taskId, progress, speed) => updateTask(taskId, {progress, speed}),
            onStatusChange: (taskId, status) => {
                if (status === 'aborted' && pausedByUserRef.current.delete(taskId)) {
                    updateTask(taskId, {status: 'paused', error: undefined});
                    return;
                }
                updateTask(taskId, {status});
            },
            onSuccess: handleUploadSuccess,
            onError: (taskId, error) => {
                updateTask(taskId, {status: 'error', error});
                activeUploadsRef.current.delete(taskId);
            },
            onUploadId: (taskId, uploadId) => updateTask(taskId, {uploadId}),
        };

        const uploadTask: UploadTask = {
            id,
            file,
            progress: 0,
            status: 'waiting',
            parts: [],
            ...metadata,
        };

        activeUploadsRef.current.set(id, uploadTask);

        startMultipartUpload(uploadTask, callbacks).catch((err) => {
            console.error('Upload failed:', err);
        });

        return id;
    }, [updateTask, handleUploadSuccess]);

    const pauseTask = useCallback((taskId: string) => {
        // Mark intent BEFORE aborting so the engine's late `aborted` callback
        // cannot flip the task away from `paused` (BUG-473).
        pausedByUserRef.current.add(taskId);
        cancelUpload(taskId);
        updateTask(taskId, {status: 'paused', error: undefined});
        activeUploadsRef.current.delete(taskId);
    }, [updateTask]);

    const resumeTask = useCallback((taskId: string) => {
        const existingTask = tasks.find(t => t.id === taskId);
        const file = fileMapRef.current.get(taskId);
        if (!existingTask || !file) return;

        updateTask(taskId, {status: 'waiting', error: undefined});

        const callbacks: UploadCallbacks = {
            onProgress: (id, progress, speed) => updateTask(id, {progress, speed}),
            onStatusChange: (id, status) => {
                if (status === 'aborted' && pausedByUserRef.current.delete(id)) {
                    updateTask(id, {status: 'paused', error: undefined});
                    return;
                }
                updateTask(id, {status});
            },
            // I11 + BUG-472: resumed upload goes through the same success path
            // (visibility polling included), so the media list refresh is kept.
            onSuccess: handleUploadSuccess,
            onError: (id, error) => {
                updateTask(id, {status: 'error', error});
                activeUploadsRef.current.delete(id);
            },
            onUploadId: (id, uploadId) => updateTask(id, {uploadId}),
        };

        const uploadTask: UploadTask = {
            id: taskId,
            file,
            progress: existingTask.progress,
            status: 'waiting',
            parts: existingTask.parts || [],
            uploadId: existingTask.uploadId,
            title: existingTask.title,
            description: existingTask.description,
            categoryId: existingTask.categoryId,
            tags: existingTask.tags,
            channelId: existingTask.channelId,
            // BUG-473: a completed session may have produced media before the
            // browser lost the `complete` response. Carry the persisted token
            // into the resume engine as a fallback for the listParts branch.
            shortToken: existingTask.shortToken,
        };

        activeUploadsRef.current.set(taskId, uploadTask);

        startMultipartUpload(uploadTask, callbacks).catch((err) => {
            console.error('Resume upload failed:', err);
        });
    }, [tasks, updateTask, handleUploadSuccess]);

    const cancelTask = useCallback((taskId: string) => {
        pausedByUserRef.current.delete(taskId);
        cancelUpload(taskId);
        updateTask(taskId, {status: 'aborted'});
        activeUploadsRef.current.delete(taskId);
    }, [updateTask]);

    const removeTask = useCallback((taskId: string) => {
        pausedByUserRef.current.delete(taskId);
        cancelUpload(taskId);
        activeUploadsRef.current.delete(taskId);
        fileMapRef.current.delete(taskId);
        setTasks(prev => prev.filter(t => t.id !== taskId));
    }, []);

    const clearCompleted = useCallback(() => {
        // BUG-472: `ready` is a completed-and-visible task; clear it like the
        // legacy `success`. `processing`/`review_pending` stay — bytes landed
        // but not yet playable (transcoding or awaiting admin approval).
        setTasks(prev => prev.filter(t =>
            t.status !== 'success' && t.status !== 'ready' && t.status !== 'aborted' && t.status !== 'error'));
    }, []);

    // BUG-472 revisit: resume visibility tracking for tasks whose server-side
    // state may have advanced while the tab was idle. Called on panel open and
    // on window focus — admin approval is async/human and routinely outlives the
    // bounded 180s poll, so without this the task froze at `review_pending`.
    const recheckTasks = useCallback(async () => {
        const pending = tasksRef.current.filter(t =>
            (t.status === 'processing' || t.status === 'review_pending') && !!t.shortToken);
        if (!pending.length) return;
        await Promise.all(pending.map(async (t) => {
            try {
                const detail = await mediaApi.get(t.shortToken as string);
                const state = resolvePostUploadState(detail);
                if (state === 'ready') {
                    updateTask(t.id, {status: 'ready', error: undefined});
                    queryClient.invalidateQueries({queryKey: ['media', 'list']});
                } else if (state === 'error') {
                    updateTask(t.id, {status: 'error', error: 'Media unavailable (transcode failed or rejected)'});
                } else if (state === 'review_pending' && t.status !== 'review_pending') {
                    updateTask(t.id, {status: 'review_pending', error: undefined});
                }
            } catch {
                // transient — leave the current status intact
            }
        }));
    }, [updateTask, queryClient]);

    // I10: persist after every task-state change. GlobalUploadTask.file holds
    // only serializable metadata (name/size/type), never the File object.
    useEffect(() => {
        try {
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
        } catch {
            // Storage disabled/quota: non-fatal, progress center still works in-memory.
        }
    }, [tasks]);

    // Focus recheck: resumes visibility tracking after the bounded poll closed.
    useEffect(() => {
        const onFocus = () => { void recheckTasks(); };
        window.addEventListener('focus', onFocus);
        document.addEventListener('visibilitychange', onFocus);
        return () => {
            window.removeEventListener('focus', onFocus);
            document.removeEventListener('visibilitychange', onFocus);
        };
    }, [recheckTasks]);

    // BUG-459 + BUG-472: include failed, processing AND review_pending tasks in
    // the badge count — all three are "not yet playable" from the user's view.
    // `ready` and legacy `success` are done.
    const activeCount = tasks.filter(t => ['waiting', 'initiating', 'uploading', 'completing', 'processing', 'review_pending', 'paused', 'error'].includes(t.status)).length;

    const value = useMemo<UploadContextValue>(() => ({
        tasks,
        activeCount,
        isDialogOpen,
        openDialog,
        closeDialog,
        addTask,
        pauseTask,
        resumeTask,
        cancelTask,
        removeTask,
        clearCompleted,
        recheckTasks,
    }), [tasks, activeCount, isDialogOpen, openDialog, closeDialog, addTask, pauseTask, resumeTask, cancelTask, removeTask, clearCompleted, recheckTasks]);

    return (
        <UploadContext.Provider value={value}>
            {children}
        </UploadContext.Provider>
    );
};
