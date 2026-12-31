# Cleave

Core MVP platform deployed on **Render + Supabase**: Roblox-style main UI, Studio editor (starts with a gray grid Baseplate + SpawnLocation), Friends social graph, and standalone WebSocket presence server.

## Deploy on Render + Supabase
1. **Create a Supabase project** and grab:
   - `DATABASE_URL` (Transaction Pooler, port `6543`, with `?pgbouncer=true`)
   - `DIRECT_URL` (Session/Direct, port `5432`)
   - `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY`
2. **Push the schema & lock down RLS**:
   ```bash
   npm install
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```
   Then run `supabase/rls.sql` in the Supabase SQL Editor.
3. **Deploy to Render** using the included `render.yaml` Blueprint (creates `cleave-web` and `cleave-ws`):
   - Set `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` on both services.
   - Set `WS_INTERNAL_URL=https://<cleave-ws>.onrender.com`, `NEXT_PUBLIC_WS_URL=wss://<cleave-ws>.onrender.com/ws/presence`, and match `WS_INTERNAL_SECRET` between both services.

## Local Development
```bash
cp .env.example .env
npm install && npm run db:generate && npm run db:push && npm run db:seed
npm run dev      # Next.js web + API on :3000
npm run ws:dev   # Presence WebSocket server on :4001
```
