-- 0006: أي حساب يصير Super Admin يأخذ كل الصلاحيات تلقائياً (بما فيها العقود)
create or replace function public.set_user_role(p_user uuid, p_role app_role, p_contracts boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super_admin() then raise exception 'هذه العملية للـ Super Admin فقط'; end if;
  if p_user = auth.uid() and p_role <> 'super_admin' then raise exception 'لا يمكنك تخفيض صلاحيتك بنفسك'; end if;
  update public.users
     set role = p_role,
         can_manage_contracts = case when p_role = 'super_admin' then true else (p_contracts and p_role <> 'player') end
   where id = p_user;
  if not found then raise exception 'المستخدم غير موجود'; end if;
end $$;

update public.users set can_manage_contracts = true where role = 'super_admin' and not can_manage_contracts;
