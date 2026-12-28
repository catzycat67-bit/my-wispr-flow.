import {
  ArrowUpRight,
  BookOpen,
  Check,
  Cpu,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { parseDictionaryTerms } from '../lib/prompts';
import {
  type AppSettings,
  GEMINI_MODELS,
  type GeminiModelId,
  TARGET_LANGUAGES,
} from '../types/flowvoice';

interface SettingsModalProps {
  isOpen: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSaveSettings: (next: AppSettings) => void;
}

export function SettingsModal(props: SettingsModalProps) {
  if (!props.isOpen) return null;
  return <SettingsModalContent {...props} />;
}

function SettingsModalContent({
  settings,
  onClose,
  onSaveSettings,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<AppSettings>(() => settings);
  const [showKey, setShowKey] = useState(false);
  const [customLanguageMode, setCustomLanguageMode] = useState(
    () => !TARGET_LANGUAGES.includes(settings.targetLanguage)
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const parsedTerms = parseDictionaryTerms(draft.customDictionary);

  const handleSave = () => {
    onSaveSettings({
      ...draft,
      apiKey: draft.apiKey.trim(),
      targetLanguage: draft.targetLanguage.trim() || 'English',
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        id="settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="safe-bottom slim-scrollbar flex max-h-[90dvh] w-full max-w-lg flex-col overflow-y-auto rounded-t-3xl border border-obsidian-700 bg-obsidian-900 shadow-2xl sm:rounded-2xl"
      >
        {/* Modal Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-obsidian-700/80 bg-obsidian-900/95 px-5 py-4 backdrop-blur-md">
          <div>
            <h2 id="settings-modal-title" className="text-base font-semibold text-ink-100">
              Settings &amp; Privacy
            </h2>
            <p className="text-xs text-ink-400">
              Stored locally in your browser · Zero backend server
            </p>
          </div>
          <button
            id="close-settings-btn"
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-obsidian-700 bg-obsidian-850 text-ink-400 hover:text-ink-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="space-y-5 p-5">
          {/* 1. Gemini API Key (BYOK) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="settings-api-key-input"
                className="flex items-center gap-1.5 text-xs font-semibold text-ink-100"
              >
                <KeyRound className="h-3.5 w-3.5 text-signal-amber" />
                Gemini API Key (BYOK)
              </label>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 text-xs font-medium text-signal-amber hover:underline"
              >
                Google AI Studio
                <ArrowUpRight className="h-3 w-3" />
              </a>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <input
                  id="settings-api-key-input"
                  type={showKey ? 'text' : 'password'}
                  value={draft.apiKey}
                  onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                  placeholder="Paste your Gemini API key (AIza...)"
                  autoComplete="off"
                  spellCheck={false}
                  className="surface-inset h-10 w-full rounded-xl border border-obsidian-700 pr-9 pl-3 font-mono text-xs text-ink-100 placeholder:text-ink-500 focus:border-ink-400 focus:outline-none"
                />
                <button
                  id="settings-toggle-key-visibility"
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-ink-400 hover:text-ink-100"
                >
                  {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>

              {draft.apiKey && (
                <button
                  id="settings-clear-key-btn"
                  type="button"
                  onClick={() => setDraft({ ...draft, apiKey: '' })}
                  title="Remove saved API key"
                  aria-label="Clear saved API key"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-obsidian-700 bg-obsidian-850 text-ink-400 hover:border-signal-amber/50 hover:text-signal-amber"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-ink-500">
              Never hardcoded or uploaded to any third-party server. Audio goes straight from your
              device to <code className="font-mono text-ink-400">generativelanguage.googleapis.com</code>{' '}
              with <code className="font-mono text-ink-400">store: false</code>.
            </p>
          </div>

          {/* 2. Auto-Copy Toggle */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-obsidian-700/80 bg-obsidian-850/70 px-3.5 py-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink-100">Auto-Copy after transcription</p>
              <p className="mt-0.5 text-[11px] text-ink-400">
                Automatically copy cleaned dictation to your clipboard as soon as it finishes.
              </p>
            </div>
            <button
              id="settings-autocopy-toggle"
              type="button"
              role="switch"
              aria-checked={draft.autoCopy}
              onClick={() => setDraft({ ...draft, autoCopy: !draft.autoCopy })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                draft.autoCopy ? 'bg-signal-emerald' : 'bg-obsidian-700'
              }`}
            >
              <span
                className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-sm transition-transform ${
                  draft.autoCopy ? 'translate-x-5.5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* 3. Gemini Model Selector */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-ink-100">
              <Cpu className="h-3.5 w-3.5 text-ink-400" />
              Gemini Model
            </label>
            <div className="grid grid-cols-1 gap-2">
              {GEMINI_MODELS.map((m) => {
                const selected = draft.model === m.id;
                return (
                  <button
                    key={m.id}
                    id={`model-option-${m.id}`}
                    type="button"
                    onClick={() => setDraft({ ...draft, model: m.id as GeminiModelId })}
                    className={`flex w-full items-start justify-between gap-2 rounded-xl border p-3 text-left transition-colors ${
                      selected
                        ? 'border-ink-200/80 bg-obsidian-800'
                        : 'border-obsidian-700/80 bg-obsidian-850/50 hover:border-obsidian-600'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-ink-100">{m.label}</span>
                        <span className="rounded bg-obsidian-700 px-1.5 py-0.5 font-mono text-[10px] text-ink-200">
                          {m.badge}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-ink-400">{m.description}</p>
                    </div>
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                        selected
                          ? 'border-ink-100 bg-ink-100 text-obsidian-950'
                          : 'border-obsidian-600'
                      }`}
                    >
                      {selected && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Translate Target Language */}
          <div className="space-y-2">
            <label
              htmlFor="settings-target-language"
              className="flex items-center gap-1.5 text-xs font-semibold text-ink-100"
            >
              <Globe className="h-3.5 w-3.5 text-ink-400" />
              Translate Mode Target Language
            </label>

            <select
              id="settings-target-language"
              value={customLanguageMode ? '__custom__' : draft.targetLanguage}
              onChange={(e) => {
                if (e.target.value === '__custom__') {
                  setCustomLanguageMode(true);
                  setDraft({ ...draft, targetLanguage: '' });
                } else {
                  setCustomLanguageMode(false);
                  setDraft({ ...draft, targetLanguage: e.target.value });
                }
              }}
              className="surface-inset h-10 w-full rounded-xl border border-obsidian-700 px-3 text-xs text-ink-100 focus:border-ink-400 focus:outline-none"
            >
              {TARGET_LANGUAGES.map((lang) => (
                <option key={lang} value={lang} className="bg-obsidian-900 text-ink-100">
                  {lang}
                </option>
              ))}
              <option value="__custom__" className="bg-obsidian-900 text-ink-100">
                Custom language...
              </option>
            </select>

            {customLanguageMode && (
              <input
                id="settings-custom-language-input"
                type="text"
                value={draft.targetLanguage}
                onChange={(e) => setDraft({ ...draft, targetLanguage: e.target.value })}
                placeholder="Enter target language (e.g. Swahili, Polish, Tagalog)"
                className="surface-inset h-10 w-full rounded-xl border border-obsidian-700 px-3 text-xs text-ink-100 placeholder:text-ink-500 focus:border-ink-400 focus:outline-none"
              />
            )}
          </div>

          {/* 5. Custom Dictionary */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="settings-custom-dictionary"
                className="flex items-center gap-1.5 text-xs font-semibold text-ink-100"
              >
                <BookOpen className="h-3.5 w-3.5 text-ink-400" />
                Custom Dictionary
              </label>
              <span className="font-mono text-[11px] text-ink-400">
                {parsedTerms.length} {parsedTerms.length === 1 ? 'term' : 'terms'}
              </span>
            </div>

            <textarea
              id="settings-custom-dictionary"
              rows={3}
              value={draft.customDictionary}
              onChange={(e) => setDraft({ ...draft, customDictionary: e.target.value })}
              placeholder="Comma-separated names, slang, acronyms, or brands (e.g. FlowVoice, Antigravity, Supabase, Chinedu, SaaS)"
              className="surface-inset slim-scrollbar w-full resize-none rounded-xl border border-obsidian-700 p-3 text-xs leading-relaxed text-ink-100 placeholder:text-ink-500 focus:border-ink-400 focus:outline-none"
            />

            {parsedTerms.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {parsedTerms.slice(0, 18).map((term) => (
                  <span
                    key={term}
                    className="rounded-md border border-obsidian-700 bg-obsidian-850 px-2 py-0.5 font-mono text-[10px] text-ink-200"
                  >
                    {term}
                  </span>
                ))}
                {parsedTerms.length > 18 && (
                  <span className="px-1 py-0.5 font-mono text-[10px] text-ink-500">
                    +{parsedTerms.length - 18} more
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="sticky bottom-0 flex items-center justify-end gap-2 border-t border-obsidian-700/80 bg-obsidian-900/95 px-5 py-3.5 backdrop-blur-md">
          <button
            id="cancel-settings-btn"
            type="button"
            onClick={onClose}
            className="h-9 rounded-xl border border-obsidian-700 bg-obsidian-850 px-4 text-xs font-medium text-ink-200 hover:bg-obsidian-800"
          >
            Cancel
          </button>
          <button
            id="save-settings-btn"
            type="button"
            onClick={handleSave}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-ink-100 px-4 text-xs font-semibold text-obsidian-950 hover:bg-white active:scale-[0.98]"
          >
            <Check className="h-3.5 w-3.5" />
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}
