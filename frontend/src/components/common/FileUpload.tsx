import { useId, useRef, useState, type DragEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CircleAlert, FileText, Image as ImageIcon, RotateCcw, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ApiClientError, http } from '@/service/http';
import { acceptFor, fileProblem, formatSize, type AttachmentLimits } from './file-rules';

interface Item {
  key: string;
  file: File;
  status: 'uploading' | 'done' | 'error';
  progress: number;
  id?: string;
  error?: string;
}

interface Props {
  /** Called with the ids of uploaded files, and whether any upload is still running. */
  onChange: (ids: string[], busy: boolean) => void;
  /** Field name for error-summary links (`#field-<name>`). */
  name?: string;
  error?: string;
}

/** Staged uploads with progress, retry and remove (FR-005, R-11). Hints only; the server decides. */
export function FileUpload({ onChange, name = 'attachments', error }: Props) {
  const limits = useQuery({
    queryKey: ['catalog', 'attachment-limits'],
    queryFn: async () => (await http.get<AttachmentLimits>('/catalog/attachment-limits')).data,
    staleTime: 5 * 60_000,
  });
  const [items, setItems] = useState<Item[]>([]);
  const [notice, setNotice] = useState<string>();
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();

  // Mirrors state for callbacks that finish after later renders.
  const latest = useRef<Item[]>([]);
  const update = (fn: (prev: Item[]) => Item[]) => {
    const next = fn(latest.current);
    latest.current = next;
    setItems(next);
    onChange(
      next.filter((i) => i.status === 'done').map((i) => i.id!),
      next.some((i) => i.status === 'uploading'),
    );
  };
  const patch = (key: string, p: Partial<Item>) =>
    update((prev) => prev.map((i) => (i.key === key ? { ...i, ...p } : i)));

  const upload = async (item: Item) => {
    patch(item.key, { status: 'uploading', progress: 0, error: undefined });
    try {
      const body = new FormData();
      body.append('file', item.file);
      const { data } = await http.post<{ id: string; scanStatus: string }>('/attachments', body, {
        onUploadProgress: (e) => patch(item.key, { progress: e.total ? e.loaded / e.total : 0 }),
      });
      if (data.scanStatus !== 'CLEAN') {
        void http.delete(`/attachments/${data.id}`).catch(() => undefined);
        return patch(item.key, {
          status: 'error',
          error: 'We could not check this file for viruses yet. Try again in a few minutes.',
        });
      }
      patch(item.key, { status: 'done', progress: 1, id: data.id });
    } catch (e) {
      patch(item.key, {
        status: 'error',
        error:
          e instanceof ApiClientError && e.status
            ? e.message
            : 'The upload failed. Check your connection and try again.',
      });
    }
  };

  const add = (files: FileList | null) => {
    if (!files || !limits.data) return;
    const room = limits.data.maxPerMessage - latest.current.length;
    const chosen = Array.from(files);
    const problems: string[] = [];
    if (chosen.length > room)
      problems.push(`You can attach up to ${limits.data.maxPerMessage} files.`);
    const fresh: Item[] = [];
    for (const file of chosen.slice(0, Math.max(0, room))) {
      const problem = fileProblem(file, limits.data);
      if (problem) problems.push(problem);
      else fresh.push({ key: crypto.randomUUID(), file, status: 'uploading', progress: 0 });
    }
    setNotice(problems.join(' ') || undefined);
    update((prev) => [...prev, ...fresh]);
    fresh.forEach((i) => void upload(i));
    if (input.current) input.current.value = '';
  };

  const remove = (item: Item) => {
    if (item.id) void http.delete(`/attachments/${item.id}`).catch(() => undefined);
    update((prev) => prev.filter((i) => i.key !== item.key));
    setNotice(`${item.file.name} removed.`);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    add(e.dataTransfer.files);
  };

  const l = limits.data;
  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-col items-center gap-2 rounded-lg border-2 border-dashed border-slate-300 p-6 text-center',
          dragging && 'border-navy-700 bg-navy-50',
          error && 'border-danger-700',
        )}
      >
        <Upload aria-hidden className="size-6 text-slate-500" />
        <p>
          <span className="hidden sm:inline">Drag files here or </span>
          <Button
            id={`field-${name}`}
            type="button"
            variant="secondary"
            size="sm"
            disabled={!l}
            aria-describedby={hintId}
            onClick={() => input.current?.click()}
          >
            Choose files
          </Button>
        </p>
        <p id={hintId} className="text-slate-600">
          {l
            ? `Images, PDF, Office documents, .txt · up to ${formatSize(l.maxBytes)} each · up to ${l.maxPerMessage} files`
            : 'Loading file limits…'}
        </p>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          accept={l ? acceptFor(l) : undefined}
          onChange={(e) => add(e.target.files)}
        />
      </div>
      {error && (
        <p className="flex items-center gap-1 text-danger-700">
          <CircleAlert aria-hidden className="size-4 shrink-0" />
          {error}
        </p>
      )}
      <p role="status" className="text-slate-700 empty:hidden">
        {notice}
      </p>
      {items.length > 0 && (
        <ul aria-label="Attached files" className="space-y-2">
          {items.map((i) => {
            const Icon = i.file.type.startsWith('image/') ? ImageIcon : FileText;
            return (
              <li key={i.key} className="rounded-md border border-slate-200 bg-white p-2">
                <div className="flex items-center gap-2">
                  <Icon aria-hidden className="size-4 shrink-0 text-slate-500" />
                  <span className="min-w-0 flex-1 truncate">{i.file.name}</span>
                  <span className="text-slate-600">{formatSize(i.file.size)}</span>
                  {i.status === 'uploading' && (
                    <progress
                      className="h-2 w-20 accent-navy-700"
                      value={i.progress}
                      max={1}
                      aria-label={`Uploading ${i.file.name}`}
                    />
                  )}
                  {i.status === 'done' && <span className="text-success-700">Uploaded</span>}
                  {i.status === 'error' && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Try ${i.file.name} again`}
                      onClick={() => void upload(i)}
                    >
                      <RotateCcw aria-hidden />
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${i.file.name}`}
                    onClick={() => remove(i)}
                  >
                    <X aria-hidden />
                  </Button>
                </div>
                {i.error && <p className="mt-1 text-danger-700">{i.error}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
