import { InternationalizationProvider } from '@astryxdesign/core/i18n';
import ruRU from '@astryxdesign/core/locales/ru-RU.generated.js';
import { ToastViewport } from '@astryxdesign/core/Toast';
import type { ReactNode } from 'react';

import { ThemeModeProvider } from './themeMode';

// The Russian catalog of Astryx has no tooltip for the clear button of a field.
const MESSAGES = { 'ru-RU': { ...ruRU, '@astryx.inputClearButton.tooltip': 'Очистить' } };

/** Theme, language and toasts of a service: one choice of the theme for the whole site. */
export function FrameProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeModeProvider>
      <InternationalizationProvider locale="ru-RU" messages={MESSAGES}>
        <ToastViewport>{children}</ToastViewport>
      </InternationalizationProvider>
    </ThemeModeProvider>
  );
}
