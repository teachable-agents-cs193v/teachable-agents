# AI Consent

## Which third-party AI services receive user data

Anthropic runs our model (Claude Haiku 5.5, through Anthropic's API). No identifying information about the user is sent to Anthropic: our server sends the session's messages, Pip's notebook and the topic pack, never the student's name, email or account.

## What we found in their data policies

Anthropic's commercial terms say it may not train models on what we send through the API. For API customers it automatically deletes inputs and outputs within 30 days, except that it can keep them for up to 2 years if its automated safety systems flag them as breaking its usage policy, or longer when the law requires it. Unless a request asks for US-only processing, the model may run in any of Anthropic's regions. Sources, checked November 30, 2026: [retention](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data), [training](https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training), [commercial terms](https://www.anthropic.com/legal/commercial-terms), [data residency](https://platform.claude.com/docs/en/manage-claude/data-residency).

(Until November 2026 the app used Groq, whose policy was that they don't train on user data and keep logs only for abuse checks.)

## How we present this to users

We present this to the user with the card before each session.

## Why we chose this way of informing users

We want to present users with a card so they're fully in control of their data.
