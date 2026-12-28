import { CheckCircle2 } from 'lucide-react';

interface ToastProps {
  message: string | null;
}

export function Toast({ message }: ToastProps) {
  if (!message) return null;

  return (
    <div
      id="toast-notification"
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed top-16 left-1/2 z-50 -translate-x-1/2 px-4"
    >
      <div className="inline-flex items-center gap-2 rounded-full border border-signal-emerald/35 bg-obsidian-900/95 px-3.5 py-1.5 text-xs font-medium text-ink-100 shadow-lg backdrop-blur-md">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-signal-emerald" />
        <span className="whitespace-nowrap">{message}</span>
      </div>
    </div>
  );
}
