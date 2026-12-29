# Database Query Agent

Human-in-the-loop AI agent for MongoDB.

Ask a database in plain English. Private fields are hidden from the AI, and no query runs until you approve it.

Built on: [mongodb-mcp-server](https://github.com/mongodb-js/mongodb-mcp-server), [Vercel AI SDK](https://github.com/vercel/ai), [assistant-ui](https://github.com/assistant-ui/assistant-ui), [Ollama](https://github.com/ollama/ollama) with Qwen 3.5, Next.js. All data is fake.

![A question, the query the model wrote, the database reply and the answer](docs/answer.png)

## How it works

![Browser, Next.js server, local model, MCP server, safe view and MongoDB](docs/architecture.png)

Editable diagram: [docs/architecture.drawio](docs/architecture.drawio)

## Run

Needs Node 22+, Ollama and `ollama pull qwen3.5:9b-q4_K_M`. Use one terminal for each long command.

```bash
npm install
npm run db            # MongoDB on port 27117
npm run seed          # once: fake data, safe view, logins
npm run model         # local model server
npm run check:locks   # what the agent login can and cannot read
npm run check:agent   # one question through model, MCP and database
npm run dev           # http://127.0.0.1:3200
npm run check:approval  # with the app running: a faked approval runs nothing
npm run check:errors    # a bad query shows as failed
```

## How approval works

Every database query is shown first and runs only after you press Approve (AI SDK `toolApproval`, with signed requests). The database reply stays on screen, so you can compare it with the answer. The model is small and can make mistakes: check the reply for important numbers. After Deny, the model gets no tools for that question.

![The query waits for Approve or Deny](docs/approval.png)

## History

http://127.0.0.1:3200/history shows each question, the query, whether it was approved, denied or failed, the database reply and the answer. The server writes it to `clinic_app.audit_log`; rows are only added.

![History with one approved and one denied question](docs/history.png)

## Limits

- The model is small. It can write a wrong query or a wrong answer.
- It is a local demo for one user. The app has no login.
- A query guard and a data masker are planned, not built.
