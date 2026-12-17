# whatsapp-ai-agent-engine

Motor de IA (cérebro) do WhatsApp AI Agent, exposto via HTTP.

## Papel
- Recebe contexto (mensagem, resumo do cliente, catálogo, persona, canal) e decide a resposta.
- Suporta tool-calling por protocolo textual (`===TOOL===`), retornando `tool_call` para o backend executar.
- Integrável com qualquer IA via adapter (hoje: `opencode` local; compatível com OpenAI via adapter).

## API
- `GET /health`
- `POST /v1/respond` -> `{ type: "text", text } | { type: "tool_call", name, arguments }`
- `POST /v1/summarize` -> `{ resumo }`

## Rodar
```bash
cp .env.example .env
npm install
npm start
```

## Env
- `AGENT_HOST` / `AGENT_PORT` (padrão 127.0.0.1:4100)
- `OPENCODE_URL` / `OPENCODE_MODEL` / `OPENCODE_SERVER_USERNAME` / `OPENCODE_SERVER_PASSWORD`
- `LLM_TIMEOUT_MS` / `LLM_MAX_CONCURRENT`
