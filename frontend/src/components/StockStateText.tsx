import type { ReactNode } from 'react';

export function StockStateText({ children }: { children: ReactNode }) {
  return <p className="stock-state">{children}</p>;
}
