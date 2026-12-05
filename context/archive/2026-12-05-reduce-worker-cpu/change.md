---
change_id: reduce-worker-cpu
title: Reduce Worker CPU usage on the Cloudflare Free plan
status: archived
created: 2026-12-05
updated: 2026-12-05
archived_at: 2026-12-05T19:45:39Z
---

## Notes

Zmniejszyć zużycie CPU Workera na planie Cloudflare Free (limit 10 ms CPU/żądanie): zmierzone cpuTime z wrangler tail to /dashboard 79 ms (zimny start) i 33 ms, POST /api/flashcards/generate 8–17 ms, POST /api/flashcards 10 ms, /dashboard/flashcards 14 ms. Hipoteza do zweryfikowania (nie przyjmować jako przyczyny): middleware woła supabase.auth.getUser() na każdym żądaniu, także na stronach publicznych; ograniczenie do tras chronionych i /api. Research ma najpierw ustalić, skąd naprawdę bierze się CPU (SSR/React/parsowanie/serializacja vs czas sieci, który się nie liczy), zanim zapadnie decyzja o zmianie. Kontekst: context/deployment/deploy-plan.md, Etap 7.
