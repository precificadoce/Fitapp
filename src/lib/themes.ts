export type AppThemeId = 'obsidian' | 'midnight' | 'ember' | 'emerald' | 'light';

export interface AppThemeDefinition {
  id: AppThemeId;
  name: string;
  subtitle: string;
  isDark: boolean;
  themeColor: string;
  preview: {
    bg: string;
    card: string;
    border: string;
    accent: string;
    accent2: string;
    text: string;
    radiusPx: number;
  };
}

export const THEME_STORAGE_KEY = 'meushape_theme';

export const APP_THEMES: AppThemeDefinition[] = [
  {
    id: 'obsidian',
    name: 'Obsidian',
    subtitle: 'Escuro padrão · cantos suaves',
    isDark: true,
    themeColor: '#090C10',
    preview: {
      bg: '#090C10',
      card: '#13171D',
      border: 'rgba(255,255,255,0.12)',
      accent: '#C8F135',
      accent2: '#FF8F5E',
      text: '#F4F6F9',
      radiusPx: 14,
    },
  },
  {
    id: 'midnight',
    name: 'Oceano',
    subtitle: 'Azul técnico · bordas luminosas',
    isDark: true,
    themeColor: '#050B14',
    preview: {
      bg: '#050B14',
      card: '#0D1626',
      border: 'rgba(56,189,248,0.34)',
      accent: '#38BDF8',
      accent2: '#A78BFA',
      text: '#F1F5F9',
      radiusPx: 7,
    },
  },
  {
    id: 'ember',
    name: 'Forja',
    subtitle: 'Carbono e laranja · cantos retos',
    isDark: true,
    themeColor: '#0C0908',
    preview: {
      bg: '#0C0908',
      card: '#181210',
      border: 'rgba(255,122,47,0.36)',
      accent: '#FF7A2F',
      accent2: '#FACC15',
      text: '#FAF5F2',
      radiusPx: 3,
    },
  },
  {
    id: 'emerald',
    name: 'Esmeralda',
    subtitle: 'Preto OLED · formato arredondado',
    isDark: true,
    themeColor: '#020605',
    preview: {
      bg: '#020605',
      card: '#0A1412',
      border: 'rgba(16,229,163,0.28)',
      accent: '#10E5A3',
      accent2: '#38BDF8',
      text: '#ECFEF8',
      radiusPx: 18,
    },
  },
  {
    id: 'light',
    name: 'Claro',
    subtitle: 'Branco limpo · alto contraste',
    isDark: false,
    themeColor: '#F2F4F7',
    preview: {
      bg: '#F2F4F7',
      card: '#FFFFFF',
      border: 'rgba(15,23,42,0.14)',
      accent: '#111827',
      accent2: '#EA580C',
      text: '#0F172A',
      radiusPx: 12,
    },
  },
];

export function isValidThemeId(value: string | null | undefined): value is AppThemeId {
  return APP_THEMES.some((t) => t.id === value);
}

export function getSavedThemeId(): AppThemeId {
  if (typeof window === 'undefined') return 'obsidian';
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isValidThemeId(raw) ? raw : 'obsidian';
  } catch {
    return 'obsidian';
  }
}

export function applyAppTheme(themeId: AppThemeId): void {
  if (typeof document === 'undefined') return;
  const def = APP_THEMES.find((t) => t.id === themeId) ?? APP_THEMES[0];
  const root = document.documentElement;
  root.setAttribute('data-theme', def.id);
  root.classList.toggle('dark', def.isDark);
  root.style.colorScheme = def.isDark ? 'dark' : 'light';

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', def.themeColor);
  }

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, def.id);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
