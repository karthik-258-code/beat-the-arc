-- Scores from rooms count too. With six players taking turns, a level can last 20 minutes.
alter table public.scores drop constraint scores_seconds_check;
alter table public.scores alter column seconds type numeric(6, 2);
alter table public.scores add constraint scores_seconds_check check (seconds > 0 and seconds <= 1800);
