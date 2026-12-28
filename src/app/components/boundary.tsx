import { Component, type ReactNode } from 'react';
import { t } from '@/i18n';

/** Keeps the menu and the clock alive when one page fails, for example when a file of an older version is gone. */
export class Boundary extends Component<{ children: ReactNode }, { error: string }> {
  override state = { error: '' };
  static getDerivedStateFromError(e: unknown) { return { error: e instanceof Error ? e.message : String(e) }; }
  override render() {
    if (!this.state.error) return this.props.children;
    return <div className="p-6" role="alert"><h1 className="text-lg font-semibold">{t('app.pageError')}</h1><p className="mt-1 text-muted">{t('app.pageErrorT')}</p><pre className="my-3 overflow-auto rounded bg-panel p-3 text-sm whitespace-pre-wrap">{this.state.error}</pre><button className="btn" onClick={() => location.reload()}>{t('app.reload')}</button></div>;
  }
}
