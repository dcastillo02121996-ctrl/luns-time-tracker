import { TRACKING_BRAND } from '../../config/tracking';

export default function TrackingHeader() {
  return (
    <header className="tracking-header text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="tracking-logo-mark flex items-center justify-center shrink-0">
            <span className="font-bold text-lg tracking-tight">TRK</span>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-sky-300/90 font-semibold">
              {TRACKING_BRAND.division}
            </p>
            <h1 className="text-xl font-semibold tracking-tight text-white">{TRACKING_BRAND.name}</h1>
            <p className="text-xs text-slate-300 mt-0.5 max-w-lg">{TRACKING_BRAND.goal}</p>
          </div>
        </div>
        <span className="tracking-badge hidden sm:inline">Activity Monitoring</span>
      </div>
      <div className="tracking-header-accent h-1" />
    </header>
  );
}
