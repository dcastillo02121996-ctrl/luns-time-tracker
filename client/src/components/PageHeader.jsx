export default function PageHeader({ title, subtitle, actions }) {
  return (
    <header className="mb-6">
      <div className="page-header-banner">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-white">{title}</h1>
          {subtitle && (
            <p className="text-blue-100/90 text-sm mt-1 leading-relaxed">{subtitle}</p>
          )}
        </div>
        {actions && (
          <div className="page-header-actions flex gap-2 flex-wrap shrink-0">
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}
