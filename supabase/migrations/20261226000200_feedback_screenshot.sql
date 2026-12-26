-- A report can carry a screenshot (a small data URL, made in the browser) and where it was seen. Lists leave the
-- picture out and read `has_screenshot`; one picture is read when someone asks for it.
alter table public.feedback
  add column screenshot text not null default '',
  add column context text not null default '',
  add column has_screenshot boolean generated always as (screenshot <> '') stored,
  add constraint feedback_screenshot_is_image check (
    screenshot = '' or screenshot ~ '^data:image/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$'),
  add constraint feedback_screenshot_size check (char_length(screenshot) <= 700000),
  add constraint feedback_context_length check (char_length(context) <= 2000);
