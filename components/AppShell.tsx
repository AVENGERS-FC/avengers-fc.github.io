'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@/lib/auth';
import { supabase, isConfigured } from '@/lib/supabase';
import { Icon } from './icons';
import { Logo, cx, Loading } from './ui';

type NavItem = { href: string; label: string; icon: string; group: 'main' | 'club' | 'history' | 'admin'; admin?: boolean; contracts?: boolean; mine?: boolean };
const NAV: NavItem[] = [
  { href: '/', label: 'الرئيسية', icon: 'home', group: 'main' },
  { href: '/matches', label: 'المباريات', icon: 'ball', group: 'main' },
  { href: '/standings', label: 'ترتيب اللاعبين', icon: 'points', group: 'main' },
  { href: '/calendar', label: 'التقويم والحضور', icon: 'calendar', group: 'main' },
  { href: '/points-guide', label: 'كيف تنحسب النقاط', icon: 'star', group: 'main' },
  { href: '/lineup', label: 'الفريق الأول (التشكيلة)', icon: 'pitch', group: 'club' },
  { href: '/players', label: 'اللاعبون', icon: 'users', group: 'club' },
  { href: '/tournaments', label: 'البطولات', icon: 'trophy', group: 'club' },
  { href: '/analytics', label: 'تحليلات الأداء', icon: 'chart', group: 'club' },
  { href: '/awards', label: 'الجوائز', icon: 'medal', group: 'history' },
  { href: '/hall-of-fame', label: 'الإنجازات', icon: 'crown', group: 'history' },
  { href: '/notifications', label: 'الأخبار والإعلانات', icon: 'bell', group: 'history' },
  { href: '/admin', label: 'لوحة الإدارة', icon: 'shield', group: 'admin', admin: true },
  { href: '/contracts', label: 'العقود والمستحقات', icon: 'file', group: 'admin', contracts: true },
  { href: '/my-contract', label: 'عقدي', icon: 'file', group: 'main', mine: true },
];
const GROUPS: [NavItem['group'], string][] = [['main', ''], ['club', 'النادي'], ['history', 'الإنجازات والأخبار'], ['admin', 'الإدارة']];
const TABBAR = ['/', '/matches', '/standings', '/players'];
const PUBLIC = ['/login'];
const NON_MEMBER_OK = ['/join', '/profile', '/notifications'];

const norm = (p: string | null) => (p && p.length > 1 ? p.replace(/\/+$/, '') : p || '/');

function NavList({ items, active }: { items: NavItem[]; active: (h: string) => boolean }) {
  return (
    <nav>
      {GROUPS.map(([g, title]) => {
        const list = items.filter(i => i.group === g);
        if (!list.length) return null;
        return (
          <div key={g} className="nav-group">
            {title && <div className="nav-title">{title}</div>}
            {list.map(n => (
              <Link key={n.href} href={n.href} className={cx('nav-link', active(n.href) && 'nav-active')} aria-current={active(n.href) ? 'page' : undefined}>
                <Icon name={n.icon} size={20} /><span>{n.label}</span>
              </Link>
            ))}
          </div>
        );
      })}
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { ready, session, isAdmin, canContracts, isMember, profile, player } = useAuth();
  const path = norm(usePathname());
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  // "عقدي" يظهر فقط للاعب اللي عنده عقد
  const [hasContract, setHasContract] = useState(false);
  useEffect(() => {
    if (!player?.id) { setHasContract(false); return; }
    supabase.rpc('my_contracts').then(({ data }) => setHasContract(!!data?.length));
  }, [player?.id]);
  const [unread, setUnread] = useState(0);

  const isPublic = PUBLIC.includes(path);
  const blocked = ready && session && !isMember && !NON_MEMBER_OK.includes(path);

  useEffect(() => {
    if (!ready || !isConfigured) return;
    if (!session && !isPublic) router.replace('/login');
    else if (session && isPublic) router.replace('/');
    else if (blocked) router.replace('/join');
  }, [ready, session, isPublic, blocked, router]);

  useEffect(() => setDrawer(false), [path]);
  // لما القائمة مفتوحة نقفل تمرير الصفحة اللي وراها (الآيفون كان يمرر الصفحة بدل القائمة)
  useEffect(() => {
    if (!drawer) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [drawer]);

  // عدّاد الإشعارات + تحديث فوري
  useEffect(() => {
    if (!session) return;
    const uid = session.user.id;
    const count = () => supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', uid).is('read_at', null)
      .then(({ count }) => setUnread(count || 0));
    count();
    const ch = supabase.channel('notif-' + uid)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, () => count())
      .subscribe();
    const onFocus = () => count();
    window.addEventListener('focus', onFocus);
    return () => { supabase.removeChannel(ch); window.removeEventListener('focus', onFocus); };
  }, [session, path]);

  if (!isConfigured) return <SetupNeeded />;
  if (!ready) return <Splash />;
  if (isPublic) return <>{children}</>;
  if (!session || blocked) return <Splash />;

  const items = NAV.filter(n => (!n.admin || isAdmin) && (!n.contracts || canContracts) && (!n.mine || hasContract) && isMember);
  const active = (h: string) => (h === '/' ? path === '/' : path.startsWith(h));

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link href="/" className="brand"><Logo size={44} /><div><b>AVENGERS</b><small>FC 27 PRO CLUBS</small></div></Link>
        <NavList items={items} active={active} />
        <Link href="/profile" className="me">
          <span className="me-name">{player?.name || profile?.display_name}</span>
          <small className="muted">{profile?.role === 'super_admin' ? 'Super Admin' : profile?.role === 'admin' ? 'إداري' : 'لاعب'}</small>
        </Link>
      </aside>

      <header className="topbar">
        <button className="icon-btn" onClick={() => setDrawer(true)} aria-label="القائمة"><Icon name="menu" /></button>
        <Link href="/" className="brand brand-sm"><Logo size={34} /><b>AVENGERS</b></Link>
        <Link href="/notifications" className="icon-btn bell" aria-label="الإشعارات">
          <Icon name="bell" />{unread > 0 && <span className="dot">{unread > 9 ? '9+' : unread}</span>}
        </Link>
      </header>

      <div className="desk-bell">
        <Link href="/notifications" className="icon-btn bell" aria-label="الإشعارات">
          <Icon name="bell" />{unread > 0 && <span className="dot">{unread > 9 ? '9+' : unread}</span>}
        </Link>
        <Link href="/profile" className="icon-btn" aria-label="حسابي"><Icon name="user" /></Link>
      </div>

      <main className="main">{children}</main>

      {isMember && (
        <nav className="tabbar">
          {TABBAR.map(h => { const n = NAV.find(x => x.href === h)!; return (
            <Link key={h} href={h} className={cx('tabbar-item', active(h) && 'tabbar-active')}><Icon name={n.icon} /><span>{n.label}</span></Link>
          ); })}
          <button className={cx('tabbar-item')} onClick={() => setDrawer(true)}><Icon name="menu" /><span>المزيد</span></button>
        </nav>
      )}

      {drawer && (
        <div className="drawer-backdrop" onClick={() => setDrawer(false)}>
          <div className="drawer" role="dialog" aria-modal aria-label="القائمة" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-btn drawer-close" onClick={() => setDrawer(false)} aria-label="إغلاق القائمة">✕</button>
            <div className="brand"><Logo size={44} /><div><b>AVENGERS</b><small>FC 27 PRO CLUBS</small></div></div>
            <NavList items={items} active={active} />
            <Link href="/profile" className={cx('nav-link', active('/profile') && 'nav-active')}><Icon name="user" size={20} /><span>ملفي الشخصي</span></Link>
            <Link href="/notifications" className={cx('nav-link', active('/notifications') && 'nav-active')}><Icon name="bell" size={20} /><span>الإشعارات{unread ? ` (${unread})` : ''}</span></Link>
          </div>
        </div>
      )}
    </div>
  );
}

function Splash() {
  return <div className="splash"><Logo size={96} className="pulse" /><Loading label="" /></div>;
}

function SetupNeeded() {
  return (
    <div className="splash">
      <Logo size={96} />
      <div className="card" style={{ maxWidth: 520 }}>
        <h2>إعداد الاتصال بقاعدة البيانات</h2>
        <p className="muted">لم يتم ضبط متغيرات Supabase. أضف <code>NEXT_PUBLIC_SUPABASE_URL</code> و <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> في إعدادات الاستضافة أو ملف <code>.env.local</code> ثم أعد البناء. التفاصيل في ملف <code>docs/SETUP.md</code>.</p>
      </div>
    </div>
  );
}
