import { Link } from 'react-router-dom';

export function AuthShell({ title, subtitle, children, footer, variant = 'default' }) {
  const isSignin = variant === 'signin';

  if (isSignin) {
    return (
      <div className="auth-signin-page">
        <div className="auth-signin-bg" aria-hidden="true">
          <div className="auth-signin-bg-image" />
          <div className="auth-signin-bg-overlay" />
          <div className="auth-signin-bg-vignette" />
        </div>

        <div className="auth-signin-layout">
          <div className="auth-signin-center">
            <div className="auth-signin-brand">
              <p className="auth-signin-eyebrow">Workforce Platform</p>
              <div className="auth-signin-logo">L</div>
              <h1 className="auth-signin-title">{title}</h1>
              {subtitle && <p className="auth-signin-subtitle">{subtitle}</p>}
            </div>

            <div className="auth-signin-card">{children}</div>
            {footer && <div className="auth-signin-footer">{footer}</div>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900 p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold text-xl mx-auto">L</div>
          <h1 className="text-2xl font-semibold mt-4 text-slate-900 dark:text-white">{title}</h1>
          {subtitle && <p className="text-slate-500 text-sm mt-1">{subtitle}</p>}
        </div>
        <div className="card p-8">{children}</div>
        {footer && <div className="text-center mt-6 text-sm text-slate-500">{footer}</div>}
      </div>
    </div>
  );
}

export function AuthField({ label, type = 'text', value, onChange, required, autoComplete, minLength, signin }) {
  const inputClass = signin
    ? 'auth-signin-input'
    : 'w-full border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500';

  const labelClass = signin
    ? 'auth-signin-label'
    : 'block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1';

  return (
    <div>
      <label className={labelClass}>{label}</label>
      <input
        type={type}
        value={value}
        onChange={onChange}
        required={required}
        autoComplete={autoComplete}
        minLength={minLength}
        className={inputClass}
      />
    </div>
  );
}

export function AuthLink({ to, children }) {
  return (
    <Link to={to} className="text-blue-600 hover:underline text-sm">
      {children}
    </Link>
  );
}
