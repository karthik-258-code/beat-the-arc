-- Every stage has ten levels of its own. Seven stages make 70, and there is room for more.
alter table public.scores drop constraint scores_level_check;
alter table public.scores add constraint scores_level_check check (level between 1 and 200);
