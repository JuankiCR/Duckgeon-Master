"use client";

import Link from "next/link";
import { Hexagon, LogOut, User } from "lucide-react";
import { useAuthStore } from "@/store/authStore";

export function SessionHeader() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  return (
    <header className="border-b border-slate-800 bg-[#101620]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3">
        <div className="flex items-center gap-5">
          <Link href="/" className="flex items-center gap-2 text-sm font-bold text-white">
            <Hexagon className="h-5 w-5 text-amber-400" />
            <span>
              Duckgeon Master <span className="text-amber-400">v2</span>
            </span>
          </Link>
          <nav className="flex items-center gap-3 text-xs text-slate-300">
            <Link href="/" className="hover:text-amber-300">Campañas</Link>
            <Link href="/characters" className="hover:text-amber-300">Mis Personajes</Link>
            <Link href="/workshop" className="hover:text-amber-300">Taller</Link>
            <Link href="/profile" className="hover:text-amber-300">Perfil</Link>
          </nav>
        </div>

        {user && (
          <div className="flex items-center gap-2.5 text-xs">
            <Link
              href="/profile"
              className="dm-btn-press inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-900 py-1 pr-3 pl-1 text-slate-200 hover:border-amber-500/50"
            >
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  className="h-6 w-6 rounded-full object-cover ring-1 ring-white/10"
                />
              ) : (
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/20 text-amber-300">
                  <User className="h-3.5 w-3.5" />
                </span>
              )}
              <span>{user.name}</span>
            </Link>
            <button
              type="button"
              onClick={() => void logout()}
              className="dm-btn-press inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-300 hover:border-rose-500/50 hover:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" /> Salir
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
