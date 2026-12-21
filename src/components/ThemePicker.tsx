import { Check, Palette, X } from 'lucide-react';
import { APP_THEMES, type AppThemeId } from '../lib/themes';

interface ThemeSwatchGridProps {
  activeTheme: AppThemeId;
  onSelectTheme: (id: AppThemeId) => void;
}

export function ThemeSwatchGrid({ activeTheme, onSelectTheme }: ThemeSwatchGridProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      {APP_THEMES.map((theme) => {
        const isSelected = activeTheme === theme.id;
        return (
          <button
            key={theme.id}
            type="button"
            onClick={() => onSelectTheme(theme.id)}
            aria-pressed={isSelected}
            className={`group text-left p-3 rounded-2xl border transition flex items-center gap-3.5 ${
              isSelected
                ? 'bg-accent/12 border-accent'
                : 'bg-elevated border-line hover:border-line-strong'
            }`}
          >
            {/* Mini live preview card showing real background, card radius, border, and accents */}
            <div
              className="w-14 h-12 shrink-0 p-1.5 flex flex-col justify-between overflow-hidden"
              style={{
                backgroundColor: theme.preview.bg,
                border: `1.5px solid ${theme.preview.border}`,
                borderRadius: `${Math.min(12, theme.preview.radiusPx)}px`,
              }}
            >
              <div
                className="w-full h-5 px-1.5 flex items-center gap-1"
                style={{
                  backgroundColor: theme.preview.card,
                  border: `1px solid ${theme.preview.border}`,
                  borderRadius: `${Math.max(2, Math.min(8, Math.round(theme.preview.radiusPx * 0.55)))}px`,
                }}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: theme.preview.accent }}
                />
                <span
                  className="h-1 flex-1 rounded-full opacity-70"
                  style={{ backgroundColor: theme.preview.text }}
                />
              </div>
              <div className="flex items-center gap-1">
                <span
                  className="h-2 flex-1"
                  style={{
                    backgroundColor: theme.preview.accent,
                    borderRadius: `${Math.max(2, Math.round(theme.preview.radiusPx * 0.4))}px`,
                  }}
                />
                <span
                  className="h-2 w-3.5"
                  style={{
                    backgroundColor: theme.preview.accent2,
                    borderRadius: `${Math.max(2, Math.round(theme.preview.radiusPx * 0.4))}px`,
                  }}
                />
              </div>
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-ink leading-tight truncate">{theme.name}</p>
              <p className="text-xs text-ink-muted leading-snug mt-0.5 truncate">{theme.subtitle}</p>
            </div>

            <div
              className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition ${
                isSelected ? 'bg-accent text-accent-ink' : 'border border-line-strong text-transparent'
              }`}
            >
              <Check className="w-3.5 h-3.5 stroke-[3]" />
            </div>
          </button>
        );
      })}
    </div>
  );
}

interface ThemeModalProps {
  open: boolean;
  activeTheme: AppThemeId;
  onSelectTheme: (id: AppThemeId) => void;
  onClose: () => void;
}

export function ThemeModal({ open, activeTheme, onSelectTheme, onClose }: ThemeModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-surface rounded-t-3xl sm:rounded-3xl p-5 border border-line-strong space-y-4 max-h-[85dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-line-strong mx-auto sm:hidden shrink-0" />
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-ink inline-flex items-center gap-2">
              <Palette className="w-5 h-5 text-accent" />
              Temas e aparência
            </h2>
            <p className="text-xs text-ink-muted mt-1 leading-relaxed">
              Muda cores, bordas, cantos e estilo dos elementos em todo o aplicativo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-elevated border border-line text-ink-soft hover:text-ink shrink-0"
            aria-label="Fechar temas"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto pb-safe">
          <ThemeSwatchGrid activeTheme={activeTheme} onSelectTheme={onSelectTheme} />
        </div>
      </div>
    </div>
  );
}
