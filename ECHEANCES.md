# SubWhisper Pro — échéances datées

| Échéance | Quoi | Pourquoi | Statut |
|---|---|---|---|
| **26/01/2027 au plus tard** | Migrer `whisper-1` (transcription OpenAI) vers `gpt-transcribe` ou `gpt-live-transcribe` dans `app.html` (ligne ~2827) **et** dans `App/subwhisper/index.html` (ligne ~2629) | OpenAI coupe `whisper-1` le **26/02/2027** (signalé par `llm-cli/model_watch.py`, BLOQUANT). 1 mois de marge sur un produit payant. | 🔲 à faire — date validée par Quang le 23/11/2026 |

Avant de migrer : lire `VERDICT-MOTEURS-STT-2026-09.md` (comparatif des moteurs) ; pré-commit = Groq + Codex Terra (projet revenue prod).
