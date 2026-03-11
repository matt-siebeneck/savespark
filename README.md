# SaveSpark ⚡

**Save it. Spark it. Do it.**

AI-powered bookmark action engine that turns your saved content into actionable next steps.

## What it does
- Save any URL, post, or idea
- AI analyzes and categorizes the content
- Generates smart action cards with concrete next steps
- Execute actions directly — draft emails, build workflows, compare options

## Stack
- React + TypeScript + Vite
- Tailwind CSS + shadcn/ui
- n8n webhook backend
- OpenRouter (Claude) for AI processing

## Deploy
```bash
pnpm install
pnpm dev        # local dev
pnpm build      # production build
```

## n8n Workflows
- **Process Save** — analyzes saved content and generates action cards
- **Execute Action** — produces deliverables when you tap action buttons
