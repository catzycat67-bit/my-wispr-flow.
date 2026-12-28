import {
  BookmarkPlus,
  Check,
  ClipboardCopy,
  FilePlus2,
  Replace,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { OUTPUT_MODES, type OutputMode } from '../types/flowvoice';

interface OutputWorkspaceProps {
  text: string;
  activeMode: OutputMode;
  targetLanguage: string;
  appendMode: boolean;
  isProcessing: boolean;
  needsManualCopyFallback: boolean;
  onChangeText: (next: string) => void;
  onToggleAppendMode: () => void;
  onCopy: () => Promise<boolean>;
  onSaveToHistory: () => void;
  onClear: () => void;
}

function countWords(input: string): number {
  const trimmed = input.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function OutputWorkspace({
  text,
  activeMode,
  targetLanguage,
  appendMode,
  isProcessing,
  needsManualCopyFallback,
  onChangeText,
  onToggleAppendMode,
  onCopy,
  onSaveToHistory,
  onClear,
}: OutputWorkspaceProps) {
  const [justCopied, setJustCopied] = useState(false);

  const modeMeta = OUTPUT_MODES.find((m) => m.id === activeMode) ?? OUTPUT_MODES[0];
  const wordCount = countWords(text);
  const hasText = text.trim().length > 0;

  const handleCopyClick = async () => {
    const ok = await onCopy();
    if (ok) {
      setJustCopied(true);
      window.setTimeout(() => setJustCopied(false), 1800);
    }
  };

  return (
    <section
      aria-label="Dictation Editor"
      className="surface-elevated relative flex min-h-[220px] flex-1 flex-col overflow-hidden rounded-2xl border border-obsidian-700/85"
    >
      {/* Editor Micro-Toolbar */}
      <div className="flex items-center justify-between gap-2 border-b border-obsidian-700/65 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-obsidian-800 px-2 py-0.5 text-[11px] font-medium text-ink-200">
            {activeMode === 'translate' ? `Translate → ${targetLanguage}` : modeMeta.label}
          </span>

          <button
            id="append-mode-toggle"
            type="button"
            onClick={onToggleAppendMode}
            aria-pressed={appendMode}
            title={
              appendMode
                ? 'Append mode: New dictations add onto current text'
                : 'Replace mode: Each new dictation replaces the editor (saved in History)'
            }
            className={`inline-flex h-6.5 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
              appendMode
                ? 'border-signal-emerald/45 bg-signal-emerald-soft text-signal-emerald'
                : 'border-obsidian-700 bg-obsidian-900 text-ink-400 hover:text-ink-200'
            }`}
          >
            {appendMode ? (
              <>
                <FilePlus2 className="h-3 w-3" />
                <span>Append</span>
              </>
            ) : (
              <>
                <Replace className="h-3 w-3" />
                <span>Replace</span>
              </>
            )}
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {hasText && (
            <button
              id="save-to-history-btn"
              type="button"
              onClick={onSaveToHistory}
              aria-label="Save edited text to history"
              title="Save edited text to history"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-obsidian-700/80 bg-obsidian-900 text-ink-400 transition-colors hover:border-obsidian-600 hover:text-ink-100"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
            </button>
          )}

          {hasText && (
            <button
              id="clear-editor-btn"
              type="button"
              onClick={onClear}
              aria-label="Clear editor text"
              title="Clear editor"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-obsidian-700/80 bg-obsidian-900 text-ink-400 transition-colors hover:border-obsidian-600 hover:text-ink-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            id="copy-output-btn"
            type="button"
            disabled={!hasText}
            onClick={handleCopyClick}
            className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-all active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-35 ${
              justCopied
                ? 'bg-signal-emerald text-obsidian-950'
                : 'bg-ink-100 text-obsidian-950 hover:bg-white'
            }`}
          >
            {justCopied ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <ClipboardCopy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Fallback 1-Tap Copy Banner if Mobile Browser Blocked Async Auto-Copy */}
      {needsManualCopyFallback && hasText && (
        <div className="border-b border-signal-emerald/30 bg-signal-emerald-soft px-3.5 py-2">
          <button
            id="fallback-manual-copy-btn"
            type="button"
            onClick={handleCopyClick}
            className="flex w-full items-center justify-between text-left text-xs font-medium text-ink-100"
          >
            <span>Cleaned text ready — tap here to copy to clipboard</span>
            <span className="rounded-md bg-signal-emerald px-2 py-0.5 text-[11px] font-semibold text-obsidian-950">
              Tap to Copy
            </span>
          </button>
        </div>
      )}

      {/* Editable Dictation Textarea */}
      <div className="relative flex flex-1 flex-col">
        <textarea
          id="dictation-editor"
          value={text}
          onChange={(e) => onChangeText(e.target.value)}
          placeholder={modeMeta.placeholder}
          aria-label="Cleaned dictation output"
          className="slim-scrollbar w-full flex-1 resize-none bg-transparent p-4 text-base leading-relaxed text-ink-100 placeholder:text-ink-500 focus:outline-none sm:text-[15px]"
        />

        {/* Processing Shimmer Overlay Bar */}
        {isProcessing && (
          <div className="pointer-events-none inset-x-3 bottom-3 mx-3 mb-3 flex items-center gap-2.5 rounded-xl border border-obsidian-700 bg-obsidian-900/95 px-3.5 py-2.5 backdrop-blur-sm">
            <Sparkles className="h-4 w-4 shrink-0 animate-pulse text-signal-amber" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-ink-100">
                Transcribing &amp; polishing in {modeMeta.label} mode...
              </p>
              <div className="animate-shimmer mt-1.5 h-1.5 w-full rounded-full" />
            </div>
          </div>
        )}
      </div>

      {/* Subtle Footer Word/Char Counter on Mobile */}
      {hasText && (
        <div className="flex items-center justify-between border-t border-obsidian-800/70 px-3.5 py-1.5 font-mono text-[10px] text-ink-500">
          <span>
            {wordCount} {wordCount === 1 ? 'word' : 'words'} · {text.length} chars
          </span>
          <span>Editable before copying</span>
        </div>
      )}
    </section>
  );
}
