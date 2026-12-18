# Third-party assets and licenses

Last reviewed: December 18, 2026. Everything outside our own code that Scepter uses, and the license that allows it.
Software packages are checked automatically on every build: run `npm run license-check` for the full list
(see `docs/quality-control.md`, "Code copyright check").

## Fonts

| Asset | Where | License |
| --- | --- | --- |
| EB Garamond (Georg Duffner, Octavio Pardo) | App and website, stored with the site (npm `@fontsource/eb-garamond` 5.3.0) | SIL Open Font License 1.1: free to use, embed and sell with; the font itself may not be sold on its own |
| Schibsted Grotesk (Schibsted) | App and website (npm `@fontsource/schibsted-grotesk` 5.3.0) | SIL Open Font License 1.1 |

Both are served from our own files; nothing is loaded from Google Fonts.

## Scripture

| Asset | Where | License |
| --- | --- | --- |
| World English Bible, eBible.org edition `engwebp` | Every verse in the app, emails and the website | Public domain. Used exactly as published; credited as "World English Bible". The name "World English Bible" is a trademark of eBible.org, which allows its use for unaltered text. |

## Sound and voice

| Asset | Where | License |
| --- | --- | --- |
| Night prayer background sound | Made live on the phone by our own code (`makeNightSound` in `src/lib/night.ts`) | Our own; no outside audio file |
| Singing bowl sounds | **Not in the app yet.** The app has no audio files today; the opening and closing sound is the hum above, made by our own code. | **To do (Barbara): confirm license** when a recording is chosen: record its source, license and date here and in `docs/AUDIO_CREDITS.md` |
| Night prayer voice | The phone's own built-in voice (Web Speech) | Part of her phone's system; nothing recorded or stored |
| Designed voices (ElevenLabs) | **Not in the app yet.** **To do (Barbara):** when added, record the plan, its commercial license terms and the date here, and in `docs/AUDIO_CREDITS.md` | Commercial license (to confirm when purchased) |

## Images

| Asset | Where | License |
| --- | --- | --- |
| App icons, startup images, gift preview card | Made by our own scripts (`scripts/make-icons.cjs`, `splash-images.mjs`, `gift-preview-image.mjs`) from our wordmark and colours | Our own |
| Website images | scepter.mom (repo Website): pictures embedded in the page, source not recorded | **To do (Barbara): confirm license.** List each photo or illustration on scepter.mom, where it came from and its license |

## Words and prayers

| Asset | Where | License |
| --- | --- | --- |
| Night prayers (30), backup prayers (65), journal prompt library | The app | Written by Barbara, with editing help; owned by Scepter |
| AI-written prayers, prompts and answers | The app | Written by Anthropic's Claude models through the API. Anthropic's commercial terms assign the output to the customer (Scepter). **To do (lawyer):** confirm. |

## Services (not licensed assets, listed for completeness)

Supabase, Anthropic, Stripe, Resend, MailerLite, GitHub Pages, Porkbun: used under each company's terms of service.
