-- The page is not the only way in: the public key and a session write these tables directly, so the database holds the
-- lengths. The D1 routes hold the same ones (sets/d1/layer/server/api).
alter table public.notes
  add constraint notes_title_length check (char_length(title) <= 200),
  add constraint notes_body_length check (char_length(body) <= 20000);

alter table public.feedback
  add constraint feedback_message_length check (char_length(message) <= 4000),
  add constraint feedback_page_length check (char_length(page) <= 500);
