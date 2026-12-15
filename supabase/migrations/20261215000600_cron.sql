-- 毎日0:15（日本時間）に期間を締める。UTCでは15:15
create extension if not exists pg_cron;
select cron.schedule('finalize-periods', '15 15 * * *', $$select public.finalize_periods()$$);
