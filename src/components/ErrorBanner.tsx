import { AlertCircle, Settings, X } from 'lucide-react';
import type { FlowVoiceAppError } from '../types/flowvoice';

interface ErrorBannerProps {
  error: FlowVoiceAppError | null;
  onDismiss: () => void;
  onOpenSettings: () => void;
}

export function ErrorBanner({ error, onDismiss, onOpenSettings }: ErrorBannerProps) {
  if (!error) return null;

  return (
    <div
      id="error-alert-banner"
      role="alert"
      className="flex items-start justify-between gap-3 rounded-xl border border-signal-amber/40 bg-obsidian-900 px-3.5 py-2.5 shadow-md"
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-signal-amber" />
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink-100">{error.title}</p>
          <p className="mt-0.5 font-mono text-[11px] leading-relaxed text-ink-200 break-words">
            {error.message}
          </p>
          {error.details && (
            <p className="mt-1 text-[11px] leading-relaxed text-ink-400 break-words">
              {error.details}
            </p>
          )}
          {error.action === 'open_settings' && (
            <button
              id="error-open-settings-btn"
              type="button"
              onClick={onOpenSettings}
              className="mt-2 inline-flex items-center gap-1 rounded-lg border border-obsidian-700 bg-obsidian-800 px-2.5 py-1 text-[11px] font-medium text-ink-100 transition-colors hover:border-obsidian-600"
            >
              <Settings className="h-3 w-3" />
              Open Settings
            </button>
          )}
        </div>
      </div>

      <button
        id="dismiss-error-btn"
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss alert"
        className="shrink-0 rounded-md p-1 text-ink-400 transition-colors hover:bg-obsidian-800 hover:text-ink-100"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
