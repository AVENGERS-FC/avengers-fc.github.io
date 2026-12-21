'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, isConfigured } from './supabase';

export type Profile = { id: string; display_name: string; role: 'super_admin' | 'admin' | 'player'; can_manage_contracts: boolean };
export type Player = {
  id: string; user_id: string | null; name: string; fc_id: string; primary_position: string;
  secondary_position: string | null; avatar_url: string | null; bio: string | null; status: 'active' | 'suspended'; kicked_at?: string | null; kick_reason?: string | null;
  shirt_number: number | null; joined_at: string;
};

type Ctx = {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  player: Player | null;
  isAdmin: boolean;
  isSuper: boolean;
  canContracts: boolean;
  isMember: boolean;
  currentSeasonId: string | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthCtx = createContext<Ctx>(null as any);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [player, setPlayer] = useState<Player | null>(null);
  const [currentSeasonId, setSeason] = useState<string | null>(null);

  const load = useCallback(async (s: Session | null) => {
    setSession(s);
    if (!s) { setProfile(null); setPlayer(null); setReady(true); return; }
    const [{ data: prof }, { data: pl }, { data: season }] = await Promise.all([
      supabase.from('users').select('*').eq('id', s.user.id).maybeSingle(),
      supabase.from('players').select('*').eq('user_id', s.user.id).maybeSingle(),
      supabase.from('seasons').select('id').eq('is_current', true).maybeSingle(),
    ]);
    setProfile(prof as Profile);
    setPlayer(pl as Player);
    setSeason(season?.id ?? null);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!isConfigured) { setReady(true); return; }
    supabase.auth.getSession().then(({ data }) => load(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { load(s); });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  const role = profile?.role;
  const isAdmin = role === 'admin' || role === 'super_admin';
  const isSuper = role === 'super_admin';
  const value: Ctx = {
    ready, session, profile, player, currentSeasonId,
    isAdmin, isSuper,
    canContracts: isSuper || (role === 'admin' && !!profile?.can_manage_contracts),
    isMember: isAdmin || player?.status === 'active',
    refresh: async () => { const { data } = await supabase.auth.getSession(); await load(data.session); },
    signOut: async () => { await supabase.auth.signOut(); },
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
