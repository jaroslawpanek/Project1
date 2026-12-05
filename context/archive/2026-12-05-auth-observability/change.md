---
change_id: auth-observability
title: Raportowanie awarii auth, middleware i braku konfiguracji Supabase
status: archived
created: 2026-12-05
updated: 2026-12-05
archived_at: 2026-12-05T18:43:39Z
---

## Notes

zamknij otwarte ustalenia B1, B2, B3, P2 (oraz B4) z raportu context/audits/observability/2026-12-05_verify-generate-auth-save-review.md. Użyj istniejącego src/lib/report-error.ts w middleware.ts, api/auth/signin.ts i signup.ts; odczytaj error z getUser() i raportuj wszystko poza AuthSessionMissingError; w signin/signup raportuj status/code poza invalid_credentials; jednorazowy log przy createClient() === null; try/catch w middleware. Ograniczenia: bez e-maili w logach, bez szumu dla anonimów, plan zaczyna się od nieprzechodzącego testu.
