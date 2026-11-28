import type { ReactNode } from 'react';
import { useMediaQuery } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';

import { useAuth } from '../features/auth/AuthContext';
import { navFor } from '../features/auth/access';
import { LANGUAGES, setLanguage } from '../i18n';

export function AppShell({ title, children }: { title: string; children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const { user, logout } = useAuth();
  const desktop = useMediaQuery('(min-width:900px)');
  const language = i18n.resolvedLanguage === 'ms' ? 'ms' : 'en';

  const visible = navFor(user?.role);
  const phoneItems = navFor(user?.role, true);

  return (
    <div className="shell">
      <header className="app-header">
        <div className="app-header__left">
          <span className="wordmark">SmartStock</span>
          <h1 className="app-header__title">{title}</h1>
        </div>
        <div className="app-header__right">
          <div className="lang-switch" role="group" aria-label={t('common.language')}>
            {LANGUAGES.map((option) => (
              <button
                key={option.code}
                type="button"
                className="lang-button"
                aria-pressed={language === option.code}
                onClick={() => setLanguage(option.code)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <span className="app-header__user">{user?.name}</span>
          <button type="button" className="text-button" onClick={logout}>
            {t('nav.signOut')}
          </button>
        </div>
      </header>

      <div className="shell__body">
        {desktop ? (
          <nav className="rail" aria-label={t('nav.primary')}>
            {visible.map((entry) => (
              <NavLink key={entry.to} to={entry.to} className="rail__link">
                {t(entry.labelKey)}
              </NavLink>
            ))}
          </nav>
        ) : null}
        <main className="content">
          <div className="content__inner">{children}</div>
        </main>
      </div>

      {desktop ? null : (
        <nav className="bottom-nav" aria-label={t('nav.primary')}>
          {phoneItems.map((entry) => (
            <NavLink key={entry.to} to={entry.to} className="bottom-nav__link">
              {t(entry.labelKey)}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}
