import {
  Globe,
  List,
  Mail,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { OUTPUT_MODES, type OutputMode } from '../types/flowvoice';

interface ModeSelectorProps {
  activeMode: OutputMode;
  targetLanguage: string;
  disabled?: boolean;
  onSelectMode: (mode: OutputMode) => void;
}

const MODE_ICONS: Record<OutputMode, ReactNode> = {
  clean: <Sparkles className="h-3.5 w-3.5" />,
  message: <MessageSquare className="h-3.5 w-3.5" />,
  email: <Mail className="h-3.5 w-3.5" />,
  bullets: <List className="h-3.5 w-3.5" />,
  translate: <Globe className="h-3.5 w-3.5" />,
};

export function ModeSelector({
  activeMode,
  targetLanguage,
  disabled = false,
  onSelectMode,
}: ModeSelectorProps) {
  return (
    <nav aria-label="Output Modes" className="w-full">
      <div className="no-scrollbar flex w-full items-center justify-start gap-1.5 overflow-x-auto px-1 py-0.5 sm:justify-center">
        {OUTPUT_MODES.map((mode) => {
          const isActive = mode.id === activeMode;
          const label =
            mode.id === 'translate' && isActive
              ? `Translate · ${targetLanguage}`
              : mode.label;

          return (
            <button
              key={mode.id}
              id={`mode-pill-${mode.id}`}
              type="button"
              disabled={disabled}
              onClick={() => onSelectMode(mode.id)}
              aria-pressed={isActive}
              title={mode.description}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-all active:scale-[0.97] disabled:opacity-50 ${
                isActive
                  ? 'border-ink-200/80 bg-ink-100 text-obsidian-950 shadow-sm'
                  : 'border-obsidian-700/90 bg-obsidian-900 text-ink-400 hover:border-obsidian-600 hover:text-ink-100'
              }`}
            >
              <span className={isActive ? 'text-obsidian-950' : 'text-ink-400'}>
                {MODE_ICONS[mode.id]}
              </span>
              <span className="whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
