import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from '@tanstack/react-router';
import type { Language } from '@ocs/i18n';
import { I18nProvider } from '@ocs/ui';
import { preferredLanguage, rememberLanguage } from './language.ts';
import { installBasePath } from './base-path.ts';
import { router } from './routes.tsx';

// Sub-path deployment: /api, /mcp, /.well-known get the build's base path. No-op at the root.
installBasePath();

// Display font (tokens.css `--ocs-font-display`): the host puts its files beside the build (infra/pilot/host-deploy.sh),
// never the repo. Without them the stylesheet is missing and the page keeps Arial / YaHei.
if (import.meta.env.PROD) {
  const fonts = document.createElement('link');
  fonts.rel = 'stylesheet';
  fonts.href = `${import.meta.env.BASE_URL}fonts/fonts.css`;
  document.head.append(fonts);
}

function App() {
  const [language, setLanguage] = useState<Language>(preferredLanguage);
  return (
    <I18nProvider
      language={language}
      onLanguageChange={(next) => {
        rememberLanguage(next);
        setLanguage(next);
        document.documentElement.lang = next === 'zh' ? 'zh-CN' : 'en';
      }}
    >
      <RouterProvider router={router} />
    </I18nProvider>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('#root missing in index.html');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
