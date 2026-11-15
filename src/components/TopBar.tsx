import React from 'react';
import { LogOut, Server } from 'lucide-react';
import type { User } from '../types';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  user: User | null;
  apiModeLabel: string;
  onOpenServer: () => void;
  onLogout: () => void;
}

const ROLE_LABELS: Record<string, string> = {
  pelanggan: 'Pelanggan',
  driver: 'Kurir Driver',
  mitra: 'Mitra Laundry',
  admin: 'Admin',
  superadmin: 'Super Admin',
};

export const TopBar: React.FC<TopBarProps> = ({ user, apiModeLabel, onOpenServer, onLogout }) => {
  return (
    <header className="sticky top-0 z-30 border-b border-[#095a71] bg-[#0b6e8a] text-white">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <BrandLogo size="sm" />
          <span className="text-lg font-bold tracking-tight">Nyuci.in</span>
        </div>

        {user ? (
          <div className="hidden items-center gap-2 text-sm text-white/85 sm:flex whitespace-nowrap">
            <span>{user.nama}</span>
            <span aria-hidden="true">·</span>
            <span>{ROLE_LABELS[user.peran] || user.peran}</span>
          </div>
        ) : (
          <div className="hidden text-sm text-white/85 sm:block whitespace-nowrap">
            {apiModeLabel}
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onOpenServer}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/35 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
            title="Pengaturan Server & Peta"
          >
            <Server className="h-4 w-4" />
            <span className="hidden sm:inline">Server</span>
          </button>
          {user && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/45 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-white/15 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Keluar</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
