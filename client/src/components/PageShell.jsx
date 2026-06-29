/** Uniform full-width page layout — header, toolbar, stats, content. */

export function PageShell({ children, className = '' }) {
  return <div className={`page-shell w-full min-w-0 ${className}`}>{children}</div>;
}

export function PageToolbar({ children, className = '' }) {
  return (
    <div className={`page-toolbar card p-4 mb-5 w-full ${className}`}>
      {children}
    </div>
  );
}

export function PageStats({ children, cols = 4, className = '' }) {
  const grid =
    cols === 5 ? 'grid-cols-2 md:grid-cols-5'
    : cols === 3 ? 'grid-cols-1 sm:grid-cols-3'
    : cols === 2 ? 'grid-cols-1 sm:grid-cols-2'
    : 'grid-cols-2 lg:grid-cols-4';

  return (
    <div className={`page-stats grid ${grid} gap-4 mb-5 w-full ${className}`}>
      {children}
    </div>
  );
}

export function PageMeta({ children }) {
  return (
    <p className="text-sm text-slate-500 dark:text-slate-400 mb-4 w-full">
      {children}
    </p>
  );
}

export function PageContent({ children, className = '' }) {
  return <div className={`page-content w-full ${className}`}>{children}</div>;
}

export function PageEmpty({ children }) {
  return (
    <div className="card p-12 text-center text-slate-400 w-full">
      {children}
    </div>
  );
}
