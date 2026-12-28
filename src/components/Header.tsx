import { Clock, Settings, ShieldCheck } from 'lucide-react';
import { GEMINI_MODELS, type GeminiModelId } from '../types/flowvoice';

interface HeaderProps {
  model: GeminiModelId;
  hasApiKey: boolean;
  historyCount: number;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
}

export function Header({
  model,
  hasApiKey,
  historyCount,
  onOpenHistory,
  onOpenSettings,
}: HeaderProps) {
  const activeModel = GEMINI_MODELS.find((m) => m.id === model);
  const shortModelLabel = activeModel
    ? activeModel.label.replace('Gemini ', '')
    : model;

  return (
    <header className="safe-top sticky top-0 z-20 w-full border-b border-obsidian-700/70 bg-obsidian-950/90 backdrop-blur-md">
      <div className="mx-auto flex h-13 w-full max-w-xl items-center justify-between gap-2 px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-obsidian-700 bg-obsidian-900 shadow-sm"
          >
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none">
              <rect x="3" y="9" width="2.2" height="6" rx="1.1" fill="#F26538" />
              <rect x="7" y="6" width="2.2" height="12" rx="1.1" fill="#F4F6F9" />
              <rect x="11" y="3.5" width="2.2" height="17" rx="1.1" fill="#F26538" />
              <rect x="15" y="6" width="2.2" height="12" rx="1.1" fill="#F4F6F9" />
              <rect x="19" y="9" width="2.2" height="6" rx="1.1" fill="#F26538" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-[15px] font-semibold tracking-tight text-ink-100">
                FlowVoice
              </h1>
              <button
                id="header-model-pill"
                type="button"
                onClick={onOpenSettings}
                title="Change Gemini model or API settings"
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-obsidian-700/90 bg-obsidian-900 px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-400 transition-colors hover:border-obsidian-600 hover:text-ink-200"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    hasApiKey ? 'bg-signal-emerald' : 'bg-signal-amber'
                  }`}
                />
                {shortModelLabel}
              </button>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span
            title="BYOK: Audio goes directly from your browser to Gemini"
            className="hidden items-center gap-1 rounded-md px-2 py-1 text-[11px] text-ink-500 sm:inline-flex"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-signal-emerald" />
            Local BYOK
          </span>

          <button
            id="open-history-btn"
            type="button"
            onClick={onOpenHistory}
            aria-label={`Open dictation history (${historyCount} saved)`}
            className="relative inline-flex h-9 items-center gap-1.5 rounded-lg border border-obsidian-700/80 bg-obsidian-900 px-2.5 text-xs font-medium text-ink-200 transition-colors hover:border-obsidian-600 hover:bg-obsidian-800 active:scale-[0.98]"
          >
            <Clock className="h-3.5 w-3.5 text-ink-400" />
            <span>History</span>
            {historyCount > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-obsidian-800 px-1 font-mono text-[10px] font-semibold text-ink-200">
                {historyCount > 99 ? '99+' : historyCount}
              </span>
            )}
          </button>

          <button
            id="open-settings-btn"
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Settings"
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-obsidian-700/80 bg-obsidian-900 text-ink-200 transition-colors hover:border-obsidian-600 hover:bg-obsidian-800 active:scale-[0.98]"
          >
            <Settings className="h-4 w-4 text-ink-200" />
            {!hasApiKey && (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-obsidian-950 bg-signal-amber"
              />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
