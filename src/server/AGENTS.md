<!-- Parent: ../AGENTS.md -->

# Server (`src/server/`)

Server-side services, TRPC routers, global configuration, and backend logic
that powers LobeChat's API layer. Runs inside Next.js App Router (under
`src/app/(backend)/`) and is consumed by the SPA via TRPC client.

## Key Files

| Path                                                                  | Purpose                                                                    |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `routers/lambda/`                                                     | TRPC routers — one file per domain (primary API surface)                   |
| `routers/lambda/index.ts`                                             | Root aggregator — merges all sub-routers into `lambdaRouter`               |
| `routers/{async,mobile,tools}/`                                       | Additional TRPC router groups (async tasks, mobile, tool endpoints)        |
| `globalConfig/`                                                       | Builds `GlobalServerConfig` from env vars (auth, AI providers, files, SSO) |
| `services/`                                                           | Domain service classes (business logic, external API clients)              |
| `modules/`                                                            | Self-contained server modules (AgentRuntime, S3, PluginStore, etc.)        |
| `workflows/` + `workflows-hono/`                                      | Background workflows (QStash/Hono) for async pipelines                     |
| `agent-hono/`                                                         | Hono-based HTTP handlers and middlewares for agent endpoints               |
| `runtimeConfig/`                                                      | Runtime provider configuration                                             |
| `utils/`                                                              | Shared server helpers (speech response, URL, temp files, truncation)       |
| `ld.ts`, `manifest.ts`, `metadata.ts`, `sitemap.ts`, `translation.ts` | Top-level server utilities (launchdarkly, web app manifest, SEO, i18n)     |

## Subdirectories

| Directory         | Description                                                                                                                                   |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `routers/lambda/` | \~70 TRPC sub-routers. Each file exports a named router registered in `index.ts`.                                                             |
| `services/`       | \~60+ service classes — one per domain (agent, chat, ragflow, task, etc.).                                                                    |
| `modules/`        | `AgentRuntime`, `AgentTracing`, `AssistantStore`, `ContentChunk`, `GitHub`, `KeyVaultsEncrypt`, `Mecha`, `ModelRuntime`, `PluginStore`, `S3`. |
| `globalConfig/`   | Parsers for server-wide config: AI providers, auth, default agent, files, memory, system agent.                                               |
| `workflows/`      | In-process workflow modules (e.g. `agentEvalRun`, `agentSignal`).                                                                             |
| `workflows-hono/` | Hono + QStash workflows (`task`, `memory-user-memory`, `agent-signal`).                                                                       |

## For AI Agents

### TRPC Router Pattern

All lambda routers follow the same structure. Always import procedures from
`@/libs/trpc/lambda`:

```ts
import { authedProcedure, router } from '@/libs/trpc/lambda';
import { serverDatabase } from '@/libs/trpc/lambda/middleware';

// Attach middleware + inject models/services into ctx
const myProcedure = authedProcedure.use(serverDatabase).use(async (opts) => {
  return opts.next({
    ctx: { myService: new MyService(opts.ctx.serverDB, opts.ctx.userId) },
  });
});

export const myRouter = router({
  list: myProcedure.query(async ({ ctx }) => ctx.myService.list()),
  create: myProcedure.input(MySchema).mutation(async ({ ctx, input }) => {
    return ctx.myService.create(input);
  }),
});
```

Available procedures:

- `publicProcedure` — no auth, telemetry only
- `authedProcedure` — OIDC + user auth (most endpoints)
- `heteroAuthedProcedure` — `hetero-operation` JWT for agent ingest/finish

### Registering a Router

Every new router **must** be registered in `routers/lambda/index.ts`:

1. Import: `import { myRouter } from './myRouter';`
2. Add to the `router({ ... })` call: `my: myRouter,` (alphabetical order)

### Service Class Pattern

Services live in `services/<domain>/` and encapsulate business logic and
external API calls. Routers should delegate — never inline business logic.

```ts
export interface MyServiceOptions {
  userId: string; /* ... */
}

export class MyService {
  constructor(private opts: MyServiceOptions) {}
  async list() {
    /* ... */
  }
}
```

### RAGFlow Integration

- Service: `services/ragflow/` — wraps `RagFlowClient` with business logic
  (dataset listing, semantic search). Reads config from `@/config/ragflow`.
- Router: `routers/lambda/ragflow.ts` — exposes `listDatasets` and `search`
  procedures. Instantiates `RagFlowService` per-request via `ragFlowProcedure`
  middleware (pattern: inject service into `ctx`).
- Registered as `ragflow` in the root lambda router.

## Dependencies

- `@trpc/server` (v11) — type-safe RPC framework; procedures and routers
- `zod` — input validation schemas
- Drizzle ORM (`@/database/models/*`) — database access via model classes
- `@lobechat/const`, `@lobechat/types`, `@lobechat/business-const` — shared
  constants and types
- `debug` — namespaced logging (`lobe-server:*`)
- `better-auth` — auth/SSO provider parsing (via `globalConfig/`)
- Hono + QStash — for `workflows-hono/` and `agent-hono/` async pipelines

## Conventions

- Prefer `serverDatabase` middleware over directly importing a DB client — it
  gives each request its own tenant-scoped connection.
- Keep router files thin: validate input → call service → return result.
- Service constructors take `userId` (and optionally `serverDB`) for
  tenant isolation.
- All env-driven config is parsed once in `@/config/*` or `@/envs/*`; never
  read `process.env` directly inside a service.
