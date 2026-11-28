import { useEffect, type ReactNode } from 'react';
import { useMediaQuery } from '@mui/material';

// Phone: a full page. Desktop: a sheet that slides in over the ledger,
// so the list stays visible behind it (DESIGN.md section 7).
export function FormShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const desktop = useMediaQuery('(min-width:900px)');

  useEffect(() => {
    if (!desktop) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [desktop, onClose]);

  if (!desktop) {
    return <div className="form-page">{children}</div>;
  }

  return (
    <div className="sheet-backdrop" onMouseDown={onClose}>
      <aside
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        {children}
      </aside>
    </div>
  );
}
