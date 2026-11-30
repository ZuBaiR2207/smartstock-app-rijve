import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Route, Routes } from 'react-router-dom';

import { AppShell } from './components/AppShell';
import { useAuth } from './features/auth/AuthContext';
import { canManage, isOwner } from './features/auth/access';
import { CategoriesPage } from './features/categories/CategoriesPage';
import { LoginPage } from './features/auth/LoginPage';
import { HistoryPage } from './features/history/HistoryPage';
import { ItemFormRoute } from './features/items/ItemFormRoute';
import { ItemImportPage } from './features/items/ItemImportPage';
import { ItemsPage } from './features/items/ItemsPage';
import { OrderDetailPage } from './features/orders/OrderDetailPage';
import { OrdersPage } from './features/orders/OrdersPage';
import { ReorderPage } from './features/reorder/ReorderPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { StockEntryPage } from './features/stock/StockEntryPage';
import { StockImportPage } from './features/stock/StockImportPage';
import { SuppliersPage } from './features/suppliers/SuppliersPage';
import { TodayPage } from './features/today/TodayPage';
import { UsersPage } from './features/users/UsersPage';

export function App() {
  const { t } = useTranslation();
  const { user, ready } = useAuth();

  if (!ready) {
    return <div className="boot" aria-busy="true" />;
  }

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/today" replace /> : <LoginPage />} />
      <Route
        path="/today"
        element={
          <Protected>
            <AppShell title={t('today.title')}>
              <TodayPage />
            </AppShell>
          </Protected>
        }
      />
      <Route
        path="/items"
        element={
          <Protected>
            <AppShell title={t('items.title')}>
              <ItemsPage />
            </AppShell>
          </Protected>
        }
      />
      <Route
        path="/stock"
        element={
          <Protected>
            <AppShell title={t('stock.title')}>
              <StockEntryPage />
            </AppShell>
          </Protected>
        }
      />
      <Route
        path="/stock/import"
        element={
          <Protected>
            <AppShell title={t('stock.title')}>
              <StockImportPage />
            </AppShell>
          </Protected>
        }
      />
      <Route
        path="/history"
        element={
          <Protected>
            <AppShell title={t('history.title')}>
              <HistoryPage />
            </AppShell>
          </Protected>
        }
      />
      <Route
        path="/items/new"
        element={
          <Protected>
            <ManagersOnly>
              <AppShell title={t('items.title')}>
                <ItemFormRoute mode="create" />
              </AppShell>
            </ManagersOnly>
          </Protected>
        }
      />
      <Route
        path="/items/import"
        element={
          <Protected>
            <ManagersOnly>
              <AppShell title={t('items.title')}>
                <ItemImportPage />
              </AppShell>
            </ManagersOnly>
          </Protected>
        }
      />
      <Route
        path="/items/:id/edit"
        element={
          <Protected>
            <ManagersOnly>
              <AppShell title={t('items.title')}>
                <ItemFormRoute mode="edit" />
              </AppShell>
            </ManagersOnly>
          </Protected>
        }
      />
      <Route
        path="/reorder"
        element={
          <Protected>
            <ManagersOnly>
              <AppShell title={t('reorder.title')}>
                <ReorderPage />
              </AppShell>
            </ManagersOnly>
          </Protected>
        }
      />
      <Route
        path="/orders"
        element={
          <Protected>
            <AppShell title={t('orders.title')}>
              <OrdersPage />
            </AppShell>
          </Protected>
        }
      />
      <Route
        path="/orders/:id"
        element={
          <Protected>
            <AppShell title={t('orders.title')}>
              <OrderDetailPage />
            </AppShell>
          </Protected>
        }
      />
      <Route
        path="/categories"
        element={
          <Protected>
            <ManagersOnly>
              <AppShell title={t('categories.title')}>
                <CategoriesPage />
              </AppShell>
            </ManagersOnly>
          </Protected>
        }
      />
      <Route
        path="/suppliers"
        element={
          <Protected>
            <ManagersOnly>
              <AppShell title={t('suppliers.title')}>
                <SuppliersPage />
              </AppShell>
            </ManagersOnly>
          </Protected>
        }
      />
      <Route
        path="/reports"
        element={
          <Protected>
            <ManagersOnly>
              <AppShell title={t('reports.title')}>
                <ReportsPage />
              </AppShell>
            </ManagersOnly>
          </Protected>
        }
      />
      <Route
        path="/users"
        element={
          <Protected>
            <OwnerOnly>
              <AppShell title={t('users.title')}>
                <UsersPage />
              </AppShell>
            </OwnerOnly>
          </Protected>
        }
      />
      <Route path="*" element={<Navigate to={user ? '/today' : '/login'} replace />} />
    </Routes>
  );
}

function Protected({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return user ? <>{children}</> : <Navigate to="/login" replace />;
}

function ManagersOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return canManage(user?.role) ? <>{children}</> : <Navigate to="/today" replace />;
}

function OwnerOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return isOwner(user?.role) ? <>{children}</> : <Navigate to="/today" replace />;
}
