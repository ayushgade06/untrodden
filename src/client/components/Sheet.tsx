import { useEffect, type ReactNode } from 'react';
import { Icon } from './Icon';

export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <section className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="grabber" />
        <header className="flex items-center justify-between px-5 pb-2">
          <h2 className="display text-xl font-semibold">{title}</h2>
          <button className="btn btn-icon btn-ghost" onClick={onClose} aria-label="Close" autoFocus>
            <Icon name="close" />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
        {footer && <footer className="px-5 pb-5 pt-2" style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}>{footer}</footer>}
      </section>
    </>
  );
}
