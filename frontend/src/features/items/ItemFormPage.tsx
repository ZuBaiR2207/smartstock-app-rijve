import { useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { ApiError } from '../../api/client';
import type { Item, ItemRequest } from '../../api/types';
import { Field } from '../../components/Field';
import { SelectField } from '../../components/SelectField';
import { createItem, fetchCategories, fetchItem, updateItem } from './api';
import { FormShell } from './FormShell';

const DECIMAL = /^\d+(\.\d{1,3})?$/;

const FORM_FIELDS = [
  'sku',
  'nameEn',
  'nameMs',
  'unit',
  'categoryId',
  'safetyStock',
  'targetLevel',
  'reviewDays',
] as const;

interface ItemFormValues {
  sku: string;
  nameEn: string;
  nameMs: string;
  unit: string;
  categoryId: string;
  perishable: boolean;
  safetyStock: string;
  targetLevel: string;
  reviewDays: string;
}

const EMPTY_VALUES: ItemFormValues = {
  sku: '',
  nameEn: '',
  nameMs: '',
  unit: '',
  categoryId: '',
  perishable: false,
  safetyStock: '',
  targetLevel: '',
  reviewDays: '7',
};

export function ItemFormPage({ itemId, onClose }: { itemId: number | null; onClose: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);

  const itemQuery = useQuery({
    queryKey: ['item', itemId],
    queryFn: () => fetchItem(itemId as number),
    enabled: itemId !== null,
  });
  const categoriesQuery = useQuery({ queryKey: ['categories'], queryFn: fetchCategories });

  const schema = useMemo(
    () =>
      z.object({
        sku: z
          .string()
          .trim()
          .min(1, t('form.errors.skuRequired'))
          .max(60, t('form.errors.skuTooLong')),
        nameEn: z
          .string()
          .trim()
          .min(1, t('form.errors.nameEnRequired'))
          .max(200, t('form.errors.nameTooLong')),
        nameMs: z.string().trim().max(200, t('form.errors.nameTooLong')),
        unit: z
          .string()
          .trim()
          .min(1, t('form.errors.unitRequired'))
          .max(20, t('form.errors.unitTooLong')),
        categoryId: z.string(),
        perishable: z.boolean(),
        safetyStock: z
          .string()
          .trim()
          .refine((value) => value === '' || DECIMAL.test(value), t('form.errors.number')),
        targetLevel: z
          .string()
          .trim()
          .refine((value) => value === '' || DECIMAL.test(value), t('form.errors.number')),
        reviewDays: z
          .string()
          .trim()
          .regex(/^\d+$/, t('form.errors.reviewDays'))
          .refine((value) => Number(value) >= 1, t('form.errors.reviewDays')),
      }),
    [t],
  );

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ItemFormValues>({
    resolver: zodResolver(schema),
    defaultValues: EMPTY_VALUES,
  });

  useEffect(() => {
    if (itemQuery.data) reset(toFormValues(itemQuery.data));
  }, [itemQuery.data, reset]);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const payload: ItemRequest = {
      sku: values.sku.trim(),
      nameEn: values.nameEn.trim(),
      nameMs: values.nameMs.trim() === '' ? null : values.nameMs.trim(),
      unit: values.unit.trim(),
      categoryId: values.categoryId === '' ? null : Number(values.categoryId),
      perishable: values.perishable,
      safetyStock: values.safetyStock === '' ? 0 : Number(values.safetyStock),
      targetLevel: values.targetLevel === '' ? null : Number(values.targetLevel),
      reviewDays: Number(values.reviewDays),
    };

    try {
      if (itemId === null) {
        await createItem(payload);
      } else {
        await updateItem(itemId, payload);
      }
      await queryClient.invalidateQueries({ queryKey: ['items'] });
      onClose();
    } catch (error) {
      if (error instanceof ApiError) {
        for (const [field, message] of Object.entries(error.fields ?? {})) {
          if (isFormField(field)) setError(field, { message });
        }
        setFormError(error.status === 409 ? error.message : t('form.errors.saveFailed'));
      } else {
        setFormError(t('form.errors.saveFailed'));
      }
    }
  });

  const title = itemId === null ? t('form.addTitle') : t('form.editTitle');
  const categories = categoriesQuery.data ?? [];
  const loading = itemId !== null && itemQuery.isPending;
  const loadFailed = itemId !== null && itemQuery.isError;

  return (
    <FormShell title={title} onClose={onClose}>
      <form className="item-form" onSubmit={onSubmit} noValidate>
        <h2 className="form-title">{title}</h2>

        {loading ? <p className="placeholder">{t('form.loading')}</p> : null}
        {loadFailed ? <p className="placeholder">{t('form.errors.loadFailed')}</p> : null}

        {!loading && !loadFailed ? (
          <>
            <section className="form-panel">
              <h3 className="form-section">{t('form.sectionDetails')}</h3>
              <Field
                id="item-sku"
                label={t('form.sku')}
                maxLength={60}
                autoFocus
                error={errors.sku?.message}
                {...register('sku')}
              />
              <Field
                id="item-name-en"
                label={t('form.nameEn')}
                maxLength={200}
                error={errors.nameEn?.message}
                {...register('nameEn')}
              />
              <Field
                id="item-name-ms"
                label={t('form.nameMs')}
                maxLength={200}
                error={errors.nameMs?.message}
                {...register('nameMs')}
              />
              <Field
                id="item-unit"
                label={t('form.unit')}
                maxLength={20}
                error={errors.unit?.message}
                {...register('unit')}
              />
              <SelectField
                id="item-category"
                label={t('form.category')}
                error={errors.categoryId?.message}
                {...register('categoryId')}
              >
                <option value="">{t('form.noCategory')}</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </SelectField>
              <label className="checkbox-row" htmlFor="item-perishable">
                <input
                  id="item-perishable"
                  type="checkbox"
                  className="checkbox-input"
                  {...register('perishable')}
                />
                <span>{t('form.perishable')}</span>
              </label>
            </section>

            <section className="form-panel">
              <h3 className="form-section">{t('form.sectionStock')}</h3>
              {itemId !== null ? <p className="form-note">{t('form.quantityLocked')}</p> : null}
              <Field
                id="item-safety-stock"
                label={t('form.safetyStock')}
                inputMode="decimal"
                error={errors.safetyStock?.message}
                {...register('safetyStock')}
              />
              <Field
                id="item-target-level"
                label={t('form.targetLevel')}
                inputMode="decimal"
                error={errors.targetLevel?.message}
                {...register('targetLevel')}
              />
              <Field
                id="item-review-days"
                label={t('form.reviewDays')}
                inputMode="numeric"
                error={errors.reviewDays?.message}
                {...register('reviewDays')}
              />
            </section>

            {formError ? (
              <p className="form-error" role="alert">
                {formError}
              </p>
            ) : null}

            <div className="form-actions">
              <Button variant="outlined" type="button" onClick={onClose}>
                {t('form.cancel')}
              </Button>
              <Button variant="contained" type="submit" disabled={isSubmitting}>
                {isSubmitting ? (
                  <CircularProgress size={20} color="inherit" aria-label={t('form.saving')} />
                ) : (
                  t('form.save')
                )}
              </Button>
            </div>
          </>
        ) : null}
      </form>
    </FormShell>
  );
}

function toFormValues(item: Item): ItemFormValues {
  return {
    sku: item.sku,
    nameEn: item.nameEn,
    nameMs: item.nameMs ?? '',
    unit: item.unit,
    categoryId: item.categoryId === null ? '' : String(item.categoryId),
    perishable: item.perishable,
    safetyStock: String(item.safetyStock),
    targetLevel: item.targetLevel === null ? '' : String(item.targetLevel),
    reviewDays: String(item.reviewDays),
  };
}

function isFormField(field: string): field is (typeof FORM_FIELDS)[number] {
  return (FORM_FIELDS as readonly string[]).includes(field);
}
