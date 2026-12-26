-- A report can carry a screenshot (a small data URL, made in the browser) and where it was seen.
alter table feedback add column screenshot text not null default '';
alter table feedback add column context text not null default '';
