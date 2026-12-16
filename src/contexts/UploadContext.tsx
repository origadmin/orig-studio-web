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
const TERMINAL_STATUSES: UploadStatus[] = ['success', 'error', 'aborted'];

// BUG-472 / G1: complete returned 200 but the media is not yet playable.
// Poll the visibility four-condition gate (mirrors backend isMediaVisible:
// encoding=success && review=reviewed && state=active && listable). Bounded so
// a stalled/failed transcode never spins forever — after the window the task
// stays `processing` with a hint, and the user can still open the edit page.
const VISIBILITY_POLL_INTERVAL_MS = 3000;
const VISIBILITY_POLL_MAX_MS = 180000;

function isMediaPlayable(m: Media): boolean {
    return m.encoding_status === 'success'
        && m.review_status === 'reviewed'
        && m.state === 'active'
        && m.listable === true;
}

function loadPersistedTasks(): GlobalUploadTask[] {
    try {
        const raw = sessionStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return (parsed as GlobalUploadTask[]).map((t) => {
            if (TERMINAL_STATUSES.includes(t.status)) return t;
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
    /** REDESIGN-B r5: preset channel (id or short_token) for the next openDialog. */
    presetChannelId: string;
    openDialog: (presetChannelId?: string) => void;
    closeDialog: () => void;
    addTask: (file: File, metadata?: Partial<Pick<UploadTask, 'title' | 'description' | 'categoryId' | 'tags' | 'channelId'>>) => string;
    pauseTask: (taskId: string) => void;
    resumeTask: (taskId: string) => void;
    cancelTask: (taskId: string) => void;
    removeTask: (taskId: string) => void;
    clearCompleted: () => void;
}

const UploadContext = createContext<UploadContextValue>({
    tasks: [],
    activeCount: 0,
    isDialogOpen: false,
    presetChannelId: '',
    openDialog: () => {},
    closeDialog: () => {},
    addTask: () => '',
    pauseTask: () => {},
    resumeTask: () => {},
    cancelTask: () => {},
    removeTask: () => {},
    clearCompleted: () => {},
});

export const useUploadState = () => useContext(UploadContext);

export const UploadProvider: React.FC<{ children: React.ReactNode }> = ({children}) => {
    const queryClient = useQueryClient();
    const [tasks, setTasks] = useState<GlobalUploadTask[]>(loadPersistedTasks);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const fileMapRef = useRef<Map<string, File>>(new Map());
    const activeUploadsRef = useRef<Map<string, UploadTask>>(new Map());

    const [presetChannelId, setPresetChannelId] = useState<string>('');
    const openDialog = useCallback((preset?: string) => {
        setPresetChannelId(preset || '');
        setIsDialogOpen(true);
    }, []);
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
        if (!token) return;

        const started = Date.now();
        const poll = async () => {
            if (Date.now() - started > VISIBILITY_POLL_MAX_MS) return; // bounded; stays `processing`
            try {
                const detail = await mediaApi.get(token);
                if (isMediaPlayable(detail)) {
                    updateTask(taskId, {status: 'ready', error: undefined});
                    queryClient.invalidateQueries({queryKey: ['media', 'list']});
                    return;
                }
            } catch {
                // draft media may be invisible on the public endpoint until published;
                // keep polling — this is an expected state, not a silent failure.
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
            onStatusChange: (taskId, status) => updateTask(taskId, {status}),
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
        cancelUpload(taskId);
        updateTask(taskId, {status: 'paused'});
        activeUploadsRef.current.delete(taskId);
    }, [updateTask]);

    const resumeTask = useCallback((taskId: string) => {
        const existingTask = tasks.find(t => t.id === taskId);
        const file = fileMapRef.current.get(taskId);
        if (!existingTask || !file) return;

        updateTask(taskId, {status: 'waiting', error: undefined});

        const callbacks: UploadCallbacks = {
            onProgress: (id, progress, speed) => updateTask(id, {progress, speed}),
            onStatusChange: (id, status) => updateTask(id, {status}),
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
        };

        activeUploadsRef.current.set(taskId, uploadTask);

        startMultipartUpload(uploadTask, callbacks).catch((err) => {
            console.error('Resume upload failed:', err);
        });
    }, [tasks, updateTask, handleUploadSuccess]);

    const cancelTask = useCallback((taskId: string) => {
        cancelUpload(taskId);
        updateTask(taskId, {status: 'aborted'});
        activeUploadsRef.current.delete(taskId);
    }, [updateTask]);

    const removeTask = useCallback((taskId: string) => {
        cancelUpload(taskId);
        activeUploadsRef.current.delete(taskId);
        fileMapRef.current.delete(taskId);
        setTasks(prev => prev.filter(t => t.id !== taskId));
    }, []);

    const clearCompleted = useCallback(() => {
        // BUG-472: `ready` is a completed-and-visible task; clear it like the
        // legacy `success`. `processing` stays — bytes landed but not playable.
        setTasks(prev => prev.filter(t =>
            t.status !== 'success' && t.status !== 'ready' && t.status !== 'aborted' && t.status !== 'error'));
    }, []);

    // I10: persist after every task-state change. GlobalUploadTask.file holds
    // only serializable metadata (name/size/type), never the File object.
    useEffect(() => {
        try {
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
        } catch {
            // Storage disabled/quota: non-fatal, progress center still works in-memory.
        }
    }, [tasks]);

    // BUG-459 + BUG-472: include failed AND processing tasks in the badge count.
    // `processing` (bytes landed, transcoding in flight) is still "in progress"
    // from the user's point of view; `ready` and legacy `success` are done.
    const activeCount = tasks.filter(t => ['waiting', 'initiating', 'uploading', 'completing', 'processing', 'paused', 'error'].includes(t.status)).length;

    const value = useMemo<UploadContextValue>(() => ({
        tasks,
        activeCount,
        isDialogOpen,
        presetChannelId,
        openDialog,
        closeDialog,
        addTask,
        pauseTask,
        resumeTask,
        cancelTask,
        removeTask,
        clearCompleted,
    }), [tasks, activeCount, isDialogOpen, presetChannelId, openDialog, closeDialog, addTask, pauseTask, resumeTask, cancelTask, removeTask, clearCompleted]);

    return (
        <UploadContext.Provider value={value}>
            {children}
        </UploadContext.Provider>
    );
};
