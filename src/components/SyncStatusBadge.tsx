import React from 'react';
import {CheckCircle2, CloudOff, RefreshCw} from 'lucide-react';

export type SyncState = 'local' | 'synced' | 'syncing' | 'offline';

interface SyncStatusBadgeProps {
  state: SyncState;
}

export const SyncStatusBadge: React.FC<SyncStatusBadgeProps> = ({state}) => {
  if (state === 'local') return null;

  if (state === 'offline') {
    return (
      <span
        role="status"
        aria-label="Status sinkronisasi: Offline"
        className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 whitespace-nowrap dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
      >
        <CloudOff className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Offline</span>
      </span>
    );
  }

  if (state === 'syncing') {
    return (
      <span
        role="status"
        aria-label="Status sinkronisasi: Menyimpan"
        className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-800 whitespace-nowrap dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
      >
        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
        <span className="hidden sm:inline">Menyimpan...</span>
      </span>
    );
  }

  return (
    <span
      role="status"
      aria-label="Status sinkronisasi: Tersinkron"
      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 whitespace-nowrap dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
    >
      <CheckCircle2 className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">Tersinkron</span>
    </span>
  );
};
