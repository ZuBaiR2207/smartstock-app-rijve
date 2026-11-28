import { useState } from 'react';
import Button from '@mui/material/Button';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { ApiError } from '../../api/client';
import type { Item, Supplier, SupplierItem, SupplierItemRequest } from '../../api/types';
import { Field } from '../../components/Field';
import { SelectField } from '../../components/SelectField';
import { formatMoney } from '../../format';
import { fetchItems } from '../items/api';
import {
  createSupplier,
  createSupplierItem,
  deactivateSupplier,
  fetchSupplierItems,
  fetchSuppliers,
  updateSupplier,
  updateSupplierItem,
} from './api';

export function SuppliersPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [editing, setEditing] = useState<Supplier | 'new' | null>(null);
  const [pricesFor, setPricesFor] = useState<Supplier | null>(null);
  const [editingPrice, setEditingPrice] = useState<SupplierItem | null>(null);

  const suppliers = useQuery({ queryKey: ['suppliers'], queryFn: fetchSuppliers });
  const supplierItems = useQuery({ queryKey: ['supplier-items'], queryFn: fetchSupplierItems });
  const items = useQuery({ queryKey: ['items', ''], queryFn: () => fetchItems('') });

  const rows = suppliers.data ?? [];
  const prices = (supplierItems.data ?? []).filter(
    (row) => pricesFor !== null && row.supplierId === pricesFor.id,
  );

  const closePrices = () => {
    setPricesFor(null);
    setEditingPrice(null);
  };

  const onDeactivate = async (supplier: Supplier) => {
    if (!window.confirm(t('suppliers.confirmDeactivate', { name: supplier.name }))) return;
    await deactivateSupplier(supplier.id);
    if (pricesFor?.id === supplier.id) closePrices();
    await queryClient.invalidateQueries({ queryKey: ['suppliers'] });
    await queryClient.invalidateQueries({ queryKey: ['supplier-items'] });
  };

  return (
    <div>
      <p className="page-sentence">{t('suppliers.sentence')}</p>

      <div className="actions-row">
        <Button variant="contained" onClick={() => setEditing('new')}>
          {t('suppliers.add')}
        </Button>
      </div>

      {editing ? (
        <SupplierForm
          key={editing === 'new' ? 'new' : editing.id}
          supplier={editing}
          onCancel={() => setEditing(null)}
        />
      ) : null}

      {suppliers.isPending ? <p className="placeholder">{t('suppliers.loading')}</p> : null}

      {suppliers.isError ? (
        <div className="placeholder">
          <p>{t('suppliers.error')}</p>
          <Button variant="outlined" onClick={() => void suppliers.refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      ) : null}

      {suppliers.data && rows.length === 0 ? (
        <p className="placeholder">{t('suppliers.empty')}</p>
      ) : null}

      {rows.length > 0 ? (
        <ul className="items__list">
          {rows.map((supplier) => (
            <li key={supplier.id} className="item-row">
              <div className="item-row__head">
                <div>
                  <p className="item-row__name">{supplier.name}</p>
                  <p className="item-row__name-ms">
                    {[supplier.phone, supplier.email].filter(Boolean).join(' · ') ||
                      t('suppliers.noContact')}
                  </p>
                </div>
              </div>
              <div className="actions-row actions-row--tight">
                <Button variant="outlined" onClick={() => setEditing(supplier)}>
                  {t('suppliers.edit')}
                </Button>
                <Button
                  variant="outlined"
                  onClick={() => {
                    setEditingPrice(null);
                    setPricesFor(supplier);
                  }}
                >
                  {t('suppliers.prices')}
                </Button>
                <Button variant="outlined" onClick={() => void onDeactivate(supplier)}>
                  {t('suppliers.deactivate')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {pricesFor ? (
        <section>
          <h3 className="section-rule">
            {t('suppliers.pricesTitle', { name: pricesFor.name })}
          </h3>

          {supplierItems.isPending ? <p className="placeholder">{t('suppliers.loading')}</p> : null}

          {prices.length === 0 && supplierItems.data ? (
            <p className="placeholder">{t('suppliers.noPrices')}</p>
          ) : null}

          {prices.length > 0 ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">{t('orders.item')}</th>
                    <th scope="col" className="numeric">
                      {t('suppliers.price')}
                    </th>
                    <th scope="col" className="numeric">
                      {t('suppliers.lead')}
                    </th>
                    <th scope="col" className="numeric">
                      {t('suppliers.pack')}
                    </th>
                    <th scope="col" />
                  </tr>
                </thead>
                <tbody>
                  {prices.map((row) => (
                    <tr key={row.id}>
                      <td>
                        {row.itemNameEn}
                        {row.preferred ? (
                          <span className="muted"> · {t('suppliers.preferred')}</span>
                        ) : null}
                      </td>
                      <td className="numeric">{formatMoney(row.unitPrice)}</td>
                      <td className="numeric">
                        {t('suppliers.days', { count: row.leadTimeDays })}
                      </td>
                      <td className="numeric">
                        {row.packSize} {row.unit}
                      </td>
                      <td className="numeric">
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => setEditingPrice(row)}
                        >
                          {t('suppliers.edit')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {items.data ? (
            <PriceForm
              key={editingPrice ? editingPrice.id : 'new'}
              supplier={pricesFor}
              items={items.data.items}
              existing={editingPrice}
              onCancel={closePrices}
            />
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function SupplierForm({
  supplier,
  onCancel,
}: {
  supplier: Supplier | 'new';
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const isNew = supplier === 'new';

  const [name, setName] = useState(isNew ? '' : supplier.name);
  const [phone, setPhone] = useState(isNew ? '' : (supplier.phone ?? ''));
  const [email, setEmail] = useState(isNew ? '' : (supplier.email ?? ''));
  const [address, setAddress] = useState(isNew ? '' : (supplier.address ?? ''));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSubmit = async () => {
    if (!name.trim()) {
      setError(t('suppliers.nameRequired'));
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
        address: address.trim() || null,
      };
      if (isNew) {
        await createSupplier(payload);
      } else {
        await updateSupplier(supplier.id, payload);
      }
      await queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      onCancel();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : t('suppliers.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="inline-form">
      <h3 className="form-section">{isNew ? t('suppliers.addTitle') : t('suppliers.editTitle')}</h3>
      <Field
        id="supplier-name"
        label={t('suppliers.name')}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <div className="form-grid">
        <Field
          id="supplier-phone"
          label={t('suppliers.phone')}
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
        />
        <Field
          id="supplier-email"
          type="email"
          label={t('suppliers.email')}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>
      <Field
        id="supplier-address"
        label={t('suppliers.address')}
        value={address}
        onChange={(event) => setAddress(event.target.value)}
      />

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="form-actions">
        <Button variant="outlined" onClick={onCancel}>
          {t('form.cancel')}
        </Button>
        <Button variant="contained" disabled={saving} onClick={() => void onSubmit()}>
          {saving ? t('common.saving') : t('common.save')}
        </Button>
      </div>
    </div>
  );
}

function PriceForm({
  supplier,
  items,
  existing,
  onCancel,
}: {
  supplier: Supplier;
  items: Item[];
  existing: SupplierItem | null;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [itemId, setItemId] = useState(existing ? String(existing.itemId) : '');
  const [price, setPrice] = useState(existing ? String(existing.unitPrice) : '');
  const [lead, setLead] = useState(existing ? String(existing.leadTimeDays) : '1');
  const [pack, setPack] = useState(existing ? String(existing.packSize) : '1');
  const [minimum, setMinimum] = useState(existing ? String(existing.minOrderQty) : '0');
  const [preferred, setPreferred] = useState(existing ? existing.preferred : false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const amount = (value: string) => /^\d+(\.\d{1,3})?$/.test(value.trim());

  const onSubmit = async () => {
    if (!itemId) {
      setError(t('suppliers.itemRequired'));
      return;
    }
    if (!amount(price) || !amount(pack) || !amount(minimum) || !amount(lead) || Number(pack) <= 0) {
      setError(t('suppliers.numbers'));
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const payload: SupplierItemRequest = {
        supplierId: supplier.id,
        itemId: Number(itemId),
        unitPrice: Number(price),
        leadTimeDays: Number(lead),
        packSize: Number(pack),
        minOrderQty: Number(minimum),
        preferred,
      };
      if (existing) {
        await updateSupplierItem(existing.id, payload);
      } else {
        await createSupplierItem(payload);
      }
      await queryClient.invalidateQueries({ queryKey: ['supplier-items'] });
      onCancel();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : t('suppliers.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="inline-form">
      <h3 className="form-section">
        {existing ? t('suppliers.editPrice') : t('suppliers.addPrice')}
      </h3>

      <SelectField
        id="price-item"
        label={t('orders.item')}
        value={itemId}
        disabled={Boolean(existing)}
        onChange={(event) => setItemId(event.target.value)}
      >
        <option value="">{t('suppliers.chooseItem')}</option>
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {item.nameEn} ({item.unit})
          </option>
        ))}
      </SelectField>

      <div className="form-grid">
        <Field
          id="price-unit"
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          label={t('suppliers.price')}
          value={price}
          onChange={(event) => setPrice(event.target.value)}
        />
        <Field
          id="price-lead"
          type="number"
          inputMode="numeric"
          min="0"
          step="1"
          label={t('suppliers.leadDays')}
          value={lead}
          onChange={(event) => setLead(event.target.value)}
        />
        <Field
          id="price-pack"
          type="number"
          inputMode="decimal"
          min="0"
          step="0.001"
          label={t('suppliers.packSize')}
          value={pack}
          onChange={(event) => setPack(event.target.value)}
        />
        <Field
          id="price-min"
          type="number"
          inputMode="decimal"
          min="0"
          step="0.001"
          label={t('suppliers.minOrder')}
          value={minimum}
          onChange={(event) => setMinimum(event.target.value)}
        />
      </div>

      <label className="checkbox-row">
        <input
          type="checkbox"
          className="checkbox-input"
          checked={preferred}
          onChange={(event) => setPreferred(event.target.checked)}
        />
        <span>{t('suppliers.preferredHint')}</span>
      </label>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="form-actions">
        <Button variant="outlined" onClick={onCancel}>
          {t('form.cancel')}
        </Button>
        <Button variant="contained" disabled={saving} onClick={() => void onSubmit()}>
          {saving ? t('common.saving') : t('suppliers.savePrice')}
        </Button>
      </div>
    </div>
  );
}
