'use client';
import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { disablePush, enablePush, getPushState, isIOS, type PushState } from '@/lib/push';
import { Button, Notice, useAction } from './ui';

/** تفعيل/إيقاف إشعارات Push على هذا الجهاز مع شرح قيود كل منصة */
export function PushToggle() {
  const { session } = useAuth();
  const [state, setState] = useState<PushState | null>(null);
  const { busy, run } = useAction();
  const refresh = () => getPushState().then(setState).catch(() => setState('unsupported'));
  useEffect(() => { refresh(); }, []);
  if (!state) return null;

  if (state === 'unconfigured') return <Notice tone="blue">🔔 إشعارات Push خارج التطبيق غير مُعدّة بعد من الإدارة. الإشعارات داخل التطبيق تعمل بشكل طبيعي.</Notice>;
  if (state === 'ios-needs-install') return (
    <Notice tone="blue">
      <div><b>📲 لتفعيل الإشعارات على iPhone</b>
        <p className="small mt-2">افتح التطبيق من Safari ← زر المشاركة ← «إضافة إلى الشاشة الرئيسية»، ثم افتحه من الأيقونة وارجع لهذه الصفحة. (يتطلب iOS 16.4 أو أحدث)</p></div>
    </Notice>
  );
  if (state === 'unsupported') return <Notice tone="blue">هذا المتصفح لا يدعم إشعارات Push. {isIOS() ? 'حدّث iOS إلى 16.4 أو أحدث.' : 'جرّب Chrome أو Edge أو Safari الحديث.'}</Notice>;
  if (state === 'denied') return <Notice tone="red">تم رفض إذن الإشعارات. فعّله من إعدادات {isIOS() ? 'iPhone ← الإشعارات ← AVENGERS' : 'المتصفح لهذا الموقع'} ثم أعد تحميل الصفحة.</Notice>;

  return (
    <div className="alert alert-gold">
      <span>{state === 'on' ? '🔔 إشعارات Push مفعّلة على هذا الجهاز' : '🔕 فعّل إشعارات Push لتصلك التنبيهات والتطبيق مغلق'}</span>
      {state === 'on'
        ? <Button small variant="ghost" loading={busy === 'off'} onClick={async () => { await run('off', disablePush, 'تم إيقاف الإشعارات على هذا الجهاز'); refresh(); }}>إيقاف</Button>
        : <Button small loading={busy === 'on'} onClick={async () => { await run('on', () => enablePush(session!.user.id), 'تم تفعيل الإشعارات ✅'); refresh(); }}>تفعيل</Button>}
    </div>
  );
}
