# Principles: what a good app here does

Read this before adding a feature, a setting, a button or a mode. Each principle comes from an app that shipped.
The second part says how each is held, and whether this project already has it.

## The principles

1. **One way to do each thing.** One definition per rule, one path for changes, one place per value. A second way
   drifts from the first, and people meet two behaviours under one name.
2. **Everything in reach, little on screen.** A feature that ships is a few clicks or a key away. It does not earn
   a permanent button by shipping.
3. **Every setting is a design decision someone did not make.** A new one names who needs it and why a good default
   cannot serve them.
4. **Nothing typed is lost**, also after a reload, a lost session or a failed request.
5. **Every change can be taken back.** Undo where possible; otherwise set aside first, and confirm what cannot be
   undone.
6. **Nothing happens by itself.** Features that send, fetch or cost something ship switched off.
7. **Say what the app will never do**, in its README: a short list people can hold it to.
8. **Answer within 100 ms or show progress.** A click changes something at once; a button that is working says so
   and cannot be clicked twice.
9. **Plain words, one word per thing.** The person's words, not the code's. An error says what happened and what to
   do.
10. **Access is decided where the data is**, never by the page.
11. **Calm and private.** No pop-ups or notifications nobody asked for, nothing personal in logs, motion that obeys
    "reduce motion".
12. **Fail clearly.** A broken input is an error, never silently replaced with a default.
13. **Measured, not felt.** Size, speed and contrast have limits a check holds.
14. **Every finding becomes a test, a roadmap line or an upstream issue**, never only a note.

## How they are held

| Pattern                                                    | Held by                                      | Here                                    |
| ---------------------------------------------------------- | -------------------------------------------- | --------------------------------------- |
| Data behind composables, pages never touch the database    | `kit-check` rule                             | has it                                  |
| A route refuses strangers and other tenants                | browser tests that ask each one              | has it                                  |
| Colours from tokens, both themes at WCAG AA                | `kit-check` rule, axe over light and dark    | has it                                  |
| Feature switched off until configured                      | runtime config flags, `pnpm run doctor`      | has it                                  |
| Every text is a key in every language                      | `kit-check` i18n                             | has it                                  |
| Size budget                                                | `pnpm size`                                  | has it                                  |
| Confirm before destroying                                  | `useConfirm`                                 | has it                                  |
| Screens photographed and looked at after visual work       | `pnpm look`                                  | has it                                  |
| Buttons lock while their click is working                  | `UTheme` in `app.vue`, a browser test        | has it                                  |
| Drafts survive a reload                                    | `useDraft`, a browser test                   | has it, on notes and feedback           |
| Undo after delete                                          | `useUndoableDelete`, a browser test          | has it, on notes                        |
| Every list has loading, empty, no-results and error states | the notes list as the pattern                | has it                                  |
| Pages and actions reachable by keyboard                    | Ctrl+K, from the same entries as the sidebar | has it                                  |
| Keys are listed, and single keys can be turned off         | "?" from the same list, a browser test       | has it                                  |
| Search finds a word typed without its accents              | `matches`, a unit test                       | has it, on notes                        |
| Search and filters survive a reload and can be shared      | `useQueryParam`, a browser test              | has it, on notes                        |
| An error says what to do, not only that it failed          | `errorKey`, a test of the texts              | has it                                  |
| Trash with a timed purge                                   | a `deleted_at` column and one purge job      | add when data is hard to make again     |
| Mail that must arrive goes through an outbox               | a table drained on a schedule                | add when a lost mail costs something    |
| Demo data is marked by a column, never an id pattern       | `demo` column, cleanup deletes by it         | add with demo data in production        |
| Money is a decimal type                                    | database type and a decimal library          | add with money                          |
| Speed budget                                               | timed loads against a seeded database        | add once there is something big to load |
