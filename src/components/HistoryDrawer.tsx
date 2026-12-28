import {
  ArrowUpLeft,
  Check,
  ClipboardCopy,
  Clock,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  type HistoryItem,
  OUTPUT_MODES,
  type OutputMode,
} from '../types/flowvoice';

interface HistoryDrawerProps {
  isOpen: boolean;
  items: HistoryItem[];
  onClose: () => void;
  onCopyItem: (text: string) => Promise<boolean>;
  onLoadToEditor: (item: HistoryItem) => void;
  onDeleteItem: (id: string) => void;
  onClearAll: () => void;
}

function formatTimestamp(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;

  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleDateString();
  }
}

export function HistoryDrawer(props: HistoryDrawerProps) {
  if (!props.isOpen) return null;
  return <HistoryDrawerContent {...props} />;
}

function HistoryDrawerContent({
  items,
  onClose,
  onCopyItem,
  onLoadToEditor,
  onDeleteItem,
  onClearAll,
}: HistoryDrawerProps) {
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | OutputMode>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (modeFilter !== 'all' && item.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        item.text.toLowerCase().includes(q) ||
        item.mode.toLowerCase().includes(q) ||
        (item.targetLanguage && item.targetLanguage.toLowerCase().includes(q))
      );
    });
  }, [items, query, modeFilter]);

  const handleCopy = async (item: HistoryItem) => {
    const ok = await onCopyItem(item.text);
    if (ok) {
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === item.id ? null : current));
      }, 1600);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-end bg-black/75 backdrop-blur-xs sm:items-stretch"
      onClick={onClose}
    >
      <aside
        id="history-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-drawer-title"
        onClick={(e) => e.stopPropagation()}
        className="safe-bottom flex h-[88dvh] w-full flex-col rounded-t-3xl border-t border-obsidian-700 bg-obsidian-900 shadow-2xl sm:h-full sm:max-w-md sm:rounded-none sm:border-t-0 sm:border-l"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-obsidian-700/80 px-5 py-4 sm:pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-ink-400" />
            <h2 id="history-drawer-title" className="text-base font-semibold text-ink-100">
              Dictation History
            </h2>
            <span className="rounded-full bg-obsidian-800 px-2 py-0.5 font-mono text-[11px] text-ink-400">
              {items.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button
                id="history-clear-all-btn"
                type="button"
                onClick={() => {
                  if (confirmClearAll) {
                    onClearAll();
                    setConfirmClearAll(false);
                  } else {
                    setConfirmClearAll(true);
                  }
                }}
                className={`h-8 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
                  confirmClearAll
                    ? 'border-signal-amber bg-signal-amber text-obsidian-950 font-semibold'
                    : 'border-obsidian-700 bg-obsidian-850 text-ink-400 hover:text-ink-100'
                }`}
              >
                {confirmClearAll ? 'Confirm Clear?' : 'Clear All'}
              </button>
            )}

            <button
              id="close-history-btn"
              type="button"
              onClick={onClose}
              aria-label="Close History"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-obsidian-700 bg-obsidian-850 text-ink-400 hover:text-ink-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search & Mode Filter Strip */}
        <div className="space-y-2.5 border-b border-obsidian-700/60 px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-500" />
            <input
              id="history-search-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search past dictations..."
              className="surface-inset h-10 w-full rounded-xl border border-obsidian-700 pr-3 pl-8.5 text-base text-ink-100 placeholder:text-ink-500 focus:border-ink-400 focus:outline-none sm:h-9 sm:text-xs"
            />
          </div>

          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
            <button
              id="history-filter-all"
              type="button"
              onClick={() => setModeFilter('all')}
              className={`h-6.5 shrink-0 rounded-full border px-2.5 text-[11px] font-medium transition-colors ${
                modeFilter === 'all'
                  ? 'border-ink-200 bg-ink-100 text-obsidian-950'
                  : 'border-obsidian-700 bg-obsidian-850 text-ink-400 hover:text-ink-200'
              }`}
            >
              All
            </button>
            {OUTPUT_MODES.map((m) => (
              <button
                key={m.id}
                id={`history-filter-${m.id}`}
                type="button"
                onClick={() => setModeFilter(m.id)}
                className={`h-6.5 shrink-0 rounded-full border px-2.5 text-[11px] font-medium transition-colors ${
                  modeFilter === m.id
                    ? 'border-ink-200 bg-ink-100 text-obsidian-950'
                    : 'border-obsidian-700 bg-obsidian-850 text-ink-400 hover:text-ink-200'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* History List */}
        <div className="slim-scrollbar flex-1 space-y-2.5 overflow-y-auto p-4">
          {filteredItems.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center text-center">
              <p className="text-xs font-medium text-ink-400">
                {items.length === 0
                  ? 'No dictations saved yet'
                  : 'No dictations match your search'}
              </p>
              <p className="mt-1 max-w-xs text-[11px] text-ink-500">
                {items.length === 0
                  ? 'Your cleaned voice notes are automatically saved locally in this browser.'
                  : 'Try clearing the search query or switching the mode filter.'}
              </p>
            </div>
          ) : (
            filteredItems.map((item) => {
              const isCopied = copiedId === item.id;
              const modeLabel =
                item.mode === 'translate' && item.targetLanguage
                  ? `Translate → ${item.targetLanguage}`
                  : OUTPUT_MODES.find((m) => m.id === item.mode)?.label ?? item.mode;

              return (
                <article
                  key={item.id}
                  className="rounded-xl border border-obsidian-700/80 bg-obsidian-850/80 p-3.5 transition-colors hover:border-obsidian-600"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-ink-400">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate rounded bg-obsidian-800 px-1.5 py-0.5 font-medium text-ink-200">
                        {modeLabel}
                      </span>
                      <span className="font-mono text-[10px] text-ink-500">
                        {(item.durationMs / 1000).toFixed(1)}s
                      </span>
                    </div>
                    <time className="shrink-0 text-[11px] text-ink-500">
                      {formatTimestamp(item.createdAt)}
                    </time>
                  </div>

                  <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-xs leading-relaxed text-ink-100">
                    {item.text}
                  </p>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-obsidian-700/50 pt-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadToEditor(item);
                        onClose();
                      }}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-obsidian-700 bg-obsidian-900 px-2.5 text-[11px] font-medium text-ink-200 hover:border-obsidian-600"
                    >
                      <ArrowUpLeft className="h-3 w-3" />
                      Open in Editor
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopy(item)}
                        className={`inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
                          isCopied
                            ? 'bg-signal-emerald text-obsidian-950'
                            : 'bg-ink-100 text-obsidian-950 hover:bg-white'
                        }`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3 w-3" />
                            Copied
                          </>
                        ) : (
                          <>
                            <ClipboardCopy className="h-3 w-3" />
                            Copy
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        aria-label="Delete dictation from history"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-obsidian-700 bg-obsidian-900 text-ink-400 hover:border-signal-amber/50 hover:text-signal-amber"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
