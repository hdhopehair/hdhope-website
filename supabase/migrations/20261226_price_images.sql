-- 僅新增價目表圖片欄位與自己的價目表更新功能；保留既有資料與權限。
begin;
alter table public.stylists add column if not exists price_images jsonb not null default '[]'::jsonb;
comment on column public.stylists.price_images is '價目表圖片，最多六張，格式 [{path,alt}]';

-- 僅允許登入設計師在自己所屬的資料夾新增圖片。
-- 不授予修改或刪除其他檔案的權限，也不變更現有管理員政策。
create or replace function public.owns_price_image_path(p_path text)
returns boolean language sql stable security definer set search_path=public
as $$
  select auth.uid() is not null and exists (
    select 1 from public.stylist_accounts a
    where a.user_id=auth.uid()
      and p_path ~ ('^price-lists/' || a.stylist_id::text || '/[a-f0-9-]+[.]webp$')
  );
$$;
revoke all on function public.owns_price_image_path(text) from public, anon;
grant execute on function public.owns_price_image_path(text) to authenticated;
drop policy if exists price_images_own_insert on storage.objects;
create policy price_images_own_insert on storage.objects for insert to authenticated
with check (bucket_id='media' and public.owns_price_image_path(name));

-- 只更新本人 price_images，不開放姓名、權限、發布狀態等其他欄位。
-- 與讀取時的圖片清單比對，避免覆寫另一個分頁或管理員剛完成的修改。
create or replace function public.update_my_price_images(p_images jsonb, p_expected_images jsonb)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare
  sid uuid;
  current_images jsonb;
  item jsonb;
begin
  if auth.uid() is null then raise exception '請先登入'; end if;
  if jsonb_typeof(p_images) is distinct from 'array' or jsonb_array_length(p_images)>6 then
    raise exception '價目表圖片必須是陣列且最多六張';
  end if;
  if (select count(*) from public.stylist_accounts where user_id=auth.uid())<>1 then
    raise exception '帳號需綁定唯一設計師';
  end if;
  select stylist_id into sid from public.stylist_accounts where user_id=auth.uid();
  select price_images into current_images from public.stylists where id=sid for update;
  if not found then raise exception '找不到設計師資料'; end if;
  if current_images is distinct from p_expected_images then
    raise exception '價目表已被更新，請重新整理後再編輯';
  end if;
  for item in select value from jsonb_array_elements(p_images) loop
    if jsonb_typeof(item) is distinct from 'object'
       or jsonb_typeof(item->'path') is distinct from 'string'
       or jsonb_typeof(item->'alt') is distinct from 'string'
       or length(item->>'alt')>300 then
      raise exception '圖片資料格式錯誤';
    end if;
    -- 可保留管理員原本放入的圖片；新圖必須是本人上傳且已存在的檔案。
    if not exists (select 1 from jsonb_array_elements(current_images) x where x->>'path'=item->>'path') then
      if not public.owns_price_image_path(item->>'path') then raise exception '只能使用本人價目表圖片'; end if;
      if not exists (select 1 from storage.objects where bucket_id='media' and name=item->>'path') then
        raise exception '圖片尚未上傳成功';
      end if;
    end if;
  end loop;
  update public.stylists set price_images=p_images where id=sid;
  return p_images;
end;
$$;
revoke all on function public.update_my_price_images(jsonb,jsonb) from public, anon;
grant execute on function public.update_my_price_images(jsonb,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
