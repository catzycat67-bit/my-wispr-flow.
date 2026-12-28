import { ArrowUpRight, Check, Eye, EyeOff, KeyRound, Lock } from 'lucide-react';
import { type FormEvent, useState } from 'react';

interface OnboardingBannerProps {
  onSaveApiKey: (apiKey: string) => void;
  onOpenSettings: () => void;
}

export function OnboardingBanner({ onSaveApiKey, onOpenSettings }: OnboardingBannerProps) {
  const [draftKey, setDraftKey] = useState('');
  const [showKey, setShowKey] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draftKey.replace(/[\r\n]+/g, '').trim();
    if (!trimmed) return;
    onSaveApiKey(trimmed);
    setDraftKey('');
  };

  return (
    <section
      aria-labelledby="onboarding-heading"
      className="surface-elevated rounded-2xl border border-obsidian-700/90 p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-obsidian-700 bg-signal-amber-soft text-signal-amber">
            <KeyRound className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2
              id="onboarding-heading"
              className="text-sm font-semibold tracking-tight text-ink-100"
            >
              Connect your Google AI Studio key
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-400">
              FlowVoice runs 100% in your browser with zero backend. Your key is stored only in{' '}
              <code className="rounded bg-obsidian-800 px-1 py-0.5 font-mono text-[11px] text-ink-200">
                localStorage
              </code>
              .
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-3.5 flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <input
            id="onboarding-api-key-input"
            type={showKey ? 'text' : 'password'}
            value={draftKey}
            onChange={(e) => setDraftKey(e.target.value)}
            placeholder="Paste Gemini API key (AIza...)"
            autoComplete="off"
            spellCheck={false}
            className="surface-inset h-10 w-full rounded-xl border border-obsidian-700 pr-9 pl-3 font-mono text-base text-ink-100 placeholder:text-ink-500 focus:border-ink-400 focus:outline-none sm:text-xs"
          />
          <button
            id="onboarding-toggle-key-visibility"
            type="button"
            onClick={() => setShowKey((prev) => !prev)}
            aria-label={showKey ? 'Hide API key' : 'Show API key'}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-ink-400 hover:text-ink-200"
          >
            {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        </div>

        <button
          id="onboarding-save-key-btn"
          type="submit"
          disabled={!draftKey.trim()}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-ink-100 px-4 text-xs font-semibold text-obsidian-950 transition-all hover:bg-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Check className="h-3.5 w-3.5" />
          Save Key
        </button>
      </form>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-obsidian-700/60 pt-2.5 text-[11px] text-ink-500">
        <span className="inline-flex items-center gap-1">
          <Lock className="h-3 w-3 text-signal-emerald" />
          Direct browser-to-Gemini HTTPS
        </span>
        <div className="flex items-center gap-3">
          <button
            id="onboarding-more-settings-btn"
            type="button"
            onClick={onOpenSettings}
            className="font-medium text-ink-400 underline-offset-2 hover:text-ink-200 hover:underline"
          >
            Custom Dictionary
          </button>
          <a
            id="onboarding-get-key-link"
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 font-medium text-signal-amber hover:underline"
          >
            Get free key
            <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>
      </div>
    </section>
  );
}
