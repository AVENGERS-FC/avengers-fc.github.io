-- 0008a: أنواع النقاط الجديدة (نظام تيتانيوم) — يُشغّل منفصلاً قبل 0008b
alter type points_kind add value if not exists 'assist';
alter type points_kind add value if not exists 'appearance';
alter type points_kind add value if not exists 'qualify';
alter type points_kind add value if not exists 'motm';
alter type points_kind add value if not exists 'clean_sheet';
alter type points_kind add value if not exists 'saves';
alter type points_kind add value if not exists 'penalty_save';
