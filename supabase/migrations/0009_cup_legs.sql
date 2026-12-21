-- مباريات الكأس ذهاب وإياب (وفاصلة عند التعادل بالمجموع)
alter table public.matches add column if not exists leg text check (leg in ('first', 'second', 'decider'));
