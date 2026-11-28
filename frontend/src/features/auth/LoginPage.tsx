import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';

import { ApiError } from '../../api/client';
import { Field } from '../../components/Field';
import { useAuth } from './AuthContext';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface LoginForm {
  email: string;
  password: string;
}

export function LoginPage() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const navigate = useNavigate();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const schema = useMemo(
    () =>
      z.object({
        email: z
          .string()
          .min(1, t('login.emailRequired'))
          .regex(EMAIL_PATTERN, t('login.emailInvalid')),
        password: z.string().min(1, t('login.passwordRequired')),
      }),
    [t],
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      await login(values.email.trim(), values.password);
      navigate('/today', { replace: true });
    } catch (error) {
      setSubmitError(
        error instanceof ApiError && error.status === 401
          ? t('login.failed')
          : t('login.unavailable'),
      );
    }
  });

  return (
    <div className="login">
      <div className="login__inner">
        <p className="login__wordmark">SmartStock</p>
        <p className="login__sentence">{t('login.sentence')}</p>
        <form className="login__form" onSubmit={onSubmit} noValidate>
          <Field
            id="login-email"
            label={t('login.email')}
            type="email"
            autoComplete="email"
            error={errors.email?.message}
            {...register('email')}
          />
          <Field
            id="login-password"
            label={t('login.password')}
            type="password"
            autoComplete="current-password"
            error={errors.password?.message}
            {...register('password')}
          />
          {submitError ? (
            <p className="login__error" role="alert">
              {submitError}
            </p>
          ) : null}
          <Button type="submit" variant="contained" disabled={isSubmitting}>
            {isSubmitting ? (
              <CircularProgress size={20} color="inherit" aria-label={t('login.submitting')} />
            ) : (
              t('login.submit')
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}
