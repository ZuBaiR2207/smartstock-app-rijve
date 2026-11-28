import { useCallback } from 'react';
import { useMediaQuery } from '@mui/material';
import { Navigate, useNavigate, useParams } from 'react-router-dom';

import { useAuth } from '../auth/AuthContext';
import { ItemFormPage } from './ItemFormPage';
import { ItemsPage } from './ItemsPage';

export function ItemFormRoute({ mode }: { mode: 'create' | 'edit' }) {
  const desktop = useMediaQuery('(min-width:900px)');
  const navigate = useNavigate();
  const { user } = useAuth();
  const params = useParams();
  const close = useCallback(() => navigate('/items'), [navigate]);

  const canEdit = user?.role === 'OWNER' || user?.role === 'MANAGER';
  const itemId = mode === 'edit' ? Number(params.id) : null;

  if (!canEdit || (mode === 'edit' && !Number.isInteger(itemId))) {
    return <Navigate to="/items" replace />;
  }

  const form = <ItemFormPage itemId={itemId} onClose={close} />;

  // On desktop the sheet sits over the ledger instead of replacing it.
  if (!desktop) return form;

  return (
    <>
      <ItemsPage />
      {form}
    </>
  );
}
