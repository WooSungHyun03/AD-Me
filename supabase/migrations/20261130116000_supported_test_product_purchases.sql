-- R010: stop selling unused plan benefits. Preserve historical products/orders/entitlements.
begin;
do $$
declare body text:=pg_get_functiondef('adme_release.marketplace_order75(text)'::regprocedure);
 needle text:='select *into item from public.products where sku=p_sku;';
begin
 if strpos(body,needle)=0 then raise exception 'Unexpected order function; review purchase gate';end if;
 execute replace(body,needle,
 'if p_sku not in(''search_run'',''job_post'',''job_application'',''creator_hot'')then raise exception ''PRODUCT_NOT_AVAILABLE''using errcode=''PT422'';end if; '||needle);
end;$$;
notify pgrst,'reload schema';
commit;
