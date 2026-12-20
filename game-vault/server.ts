import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const RAWG_BASE_URL = 'https://api.rawg.io/api';

function getRawgApiKey(): string {
  return (process.env.RAWG_API_KEY ?? '').trim();
}

function sanitizeImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function stripHtml(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractNames(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const names: string[] = [];
  for (const item of list) {
    if (item && typeof item === 'object' && 'name' in item) {
      const val = (item as { name?: unknown }).name;
      if (typeof val === 'string' && val.trim()) {
        names.push(val.trim());
      }
    }
  }
  return Array.from(new Set(names));
}

function extractPlatforms(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const names: string[] = [];
  for (const item of list) {
    if (item && typeof item === 'object' && 'platform' in item) {
      const platform = (item as { platform?: { name?: unknown } }).platform;
      if (platform && typeof platform.name === 'string' && platform.name.trim()) {
        names.push(platform.name.trim());
      }
    }
  }
  return Array.from(new Set(names));
}

function parseReleaseYear(released: unknown): number | null {
  if (typeof released !== 'string' || !/^\d{4}/.test(released)) return null;
  const year = Number.parseInt(released.slice(0, 4), 10);
  return Number.isFinite(year) ? year : null;
}

function mapRawgSummary(game: Record<string, unknown>) {
  const released =
    typeof game.released === 'string' && game.released.trim()
      ? game.released.trim()
      : null;

  return {
    rawgId: typeof game.id === 'number' ? game.id : null,
    slug: typeof game.slug === 'string' ? game.slug : null,
    title: typeof game.name === 'string' ? game.name.trim() : '',
    releaseDate: released,
    releaseYear: parseReleaseYear(released),
    coverImage: sanitizeImageUrl(game.background_image),
    genres: extractNames(game.genres),
    platforms: extractPlatforms(game.platforms),
    metacritic: typeof game.metacritic === 'number' ? game.metacritic : null,
    rawgRating:
      typeof game.rating === 'number' && game.rating > 0
        ? Math.round(game.rating * 10) / 10
        : null,
    ratingsCount: typeof game.ratings_count === 'number' ? game.ratings_count : 0,
    playtimeHours:
      typeof game.playtime === 'number' && game.playtime > 0 ? game.playtime : null,
    esrbRating:
      game.esrb_rating &&
      typeof game.esrb_rating === 'object' &&
      'name' in game.esrb_rating &&
      typeof (game.esrb_rating as { name?: unknown }).name === 'string'
        ? (game.esrb_rating as { name: string }).name
        : null,
  };
}

function mapRawgDetail(game: Record<string, unknown>) {
  const summary = mapRawgSummary(game);
  const rawDescription =
    typeof game.description_raw === 'string' && game.description_raw.trim()
      ? game.description_raw.trim()
      : stripHtml(game.description);

  const developers = extractNames(game.developers);
  const publishers = extractNames(game.publishers);
  const website = sanitizeImageUrl(game.website);
  const tags = extractNames(game.tags).slice(0, 10);

  return {
    ...summary,
    description: rawDescription || null,
    developers,
    publishers,
    developer: developers.length > 0 ? developers.join(', ') : null,
    publisher: publishers.length > 0 ? publishers.join(', ') : null,
    backgroundImageAdditional: sanitizeImageUrl(game.background_image_additional),
    website: website ?? null,
    tags,
    tba: Boolean(game.tba),
  };
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

// Simple status endpoint so the client knows whether RAWG_API_KEY is configured
app.get('/api/rawg/status', (_req, res) => {
  res.json({
    configured: Boolean(getRawgApiKey()),
  });
});

// Search games in RAWG catalog
app.get('/api/rawg/search', async (req, res) => {
  const apiKey = getRawgApiKey();
  if (!apiKey) {
    res.status(503).json({
      error: 'MISSING_API_KEY',
      message:
        'A chave da API RAWG ainda não foi configurada no servidor (RAWG_API_KEY).',
    });
    return;
  }

  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (rawQuery.length > 120) {
    res.status(400).json({
      error: 'INVALID_QUERY',
      message: 'A busca deve ter no máximo 120 caracteres.',
    });
    return;
  }

  const rawPage =
    typeof req.query.page === 'string' ? Number.parseInt(req.query.page, 10) : 1;
  const page = Number.isFinite(rawPage) ? Math.min(Math.max(rawPage, 1), 50) : 1;

  const rawPageSize =
    typeof req.query.page_size === 'string'
      ? Number.parseInt(req.query.page_size, 10)
      : 20;
  const pageSize = Number.isFinite(rawPageSize)
    ? Math.min(Math.max(rawPageSize, 1), 40)
    : 20;

  const rawOrdering =
    typeof req.query.ordering === 'string' ? req.query.ordering.trim() : '';
  const allowedOrderings = new Set([
    '-added',
    '-released',
    '-rating',
    '-metacritic',
    'name',
  ]);

  const rawGenre =
    typeof req.query.genres === 'string' ? req.query.genres.trim() : '';
  const validGenre = /^[a-z0-9-]{1,40}$/i.test(rawGenre) ? rawGenre : '';

  const url = new URL(`${RAWG_BASE_URL}/games`);
  url.searchParams.set('key', apiKey);
  url.searchParams.set('page', String(page));
  url.searchParams.set('page_size', String(pageSize));
  if (rawQuery) {
    url.searchParams.set('search', rawQuery);
    url.searchParams.set('search_precise', 'true');
  } else {
    url.searchParams.set(
      'ordering',
      allowedOrderings.has(rawOrdering) ? rawOrdering : '-added'
    );
  }
  if (allowedOrderings.has(rawOrdering) && rawQuery) {
    url.searchParams.set('ordering', rawOrdering);
  }
  if (validGenre) {
    url.searchParams.set('genres', validGenre);
  }

  try {
    const response = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });

    if (response.status === 401 || response.status === 403) {
      res.status(502).json({
        error: 'INVALID_API_KEY',
        message: 'A chave da API RAWG foi recusada pelo serviço externo.',
      });
      return;
    }

    if (response.status === 429) {
      res.status(429).json({
        error: 'RATE_LIMIT',
        message: 'Limite de consultas atingido. Aguarde alguns instantes e tente novamente.',
      });
      return;
    }

    if (!response.ok) {
      res.status(502).json({
        error: 'UPSTREAM_ERROR',
        message: 'Não foi possível consultar o catálogo RAWG no momento.',
      });
      return;
    }

    const payload = (await response.json()) as {
      count?: number;
      next?: string | null;
      previous?: string | null;
      results?: Record<string, unknown>[];
    };

    const results = Array.isArray(payload.results)
      ? payload.results.map(mapRawgSummary).filter((g) => g.rawgId !== null && g.title)
      : [];

    res.json({
      count: typeof payload.count === 'number' ? payload.count : results.length,
      page,
      hasNext: Boolean(payload.next),
      hasPrevious: Boolean(payload.previous),
      results,
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'TimeoutError';
    res.status(isTimeout ? 504 : 502).json({
      error: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
      message: isTimeout
        ? 'A consulta ao catálogo demorou demais para responder.'
        : 'Falha de conexão com o catálogo externo.',
    });
  }
});

// Get full details for a specific RAWG game ID
app.get('/api/rawg/games/:id', async (req, res) => {
  const apiKey = getRawgApiKey();
  if (!apiKey) {
    res.status(503).json({
      error: 'MISSING_API_KEY',
      message:
        'A chave da API RAWG ainda não foi configurada no servidor (RAWG_API_KEY).',
    });
    return;
  }

  const gameId = req.params.id;
  if (!/^\d{1,10}$/.test(gameId)) {
    res.status(400).json({
      error: 'INVALID_ID',
      message: 'Identificador de jogo inválido.',
    });
    return;
  }

  const url = new URL(`${RAWG_BASE_URL}/games/${gameId}`);
  url.searchParams.set('key', apiKey);

  try {
    const response = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });

    if (response.status === 404) {
      res.status(404).json({
        error: 'NOT_FOUND',
        message: 'Jogo não encontrado no catálogo RAWG.',
      });
      return;
    }

    if (response.status === 401 || response.status === 403) {
      res.status(502).json({
        error: 'INVALID_API_KEY',
        message: 'A chave da API RAWG foi recusada pelo serviço externo.',
      });
      return;
    }

    if (response.status === 429) {
      res.status(429).json({
        error: 'RATE_LIMIT',
        message: 'Limite de consultas atingido. Aguarde alguns instantes e tente novamente.',
      });
      return;
    }

    if (!response.ok) {
      res.status(502).json({
        error: 'UPSTREAM_ERROR',
        message: 'Não foi possível obter os detalhes deste jogo no momento.',
      });
      return;
    }

    const payload = (await response.json()) as Record<string, unknown>;
    res.json(mapRawgDetail(payload));
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'TimeoutError';
    res.status(isTimeout ? 504 : 502).json({
      error: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
      message: isTimeout
        ? 'A solicitação de detalhes demorou demais para responder.'
        : 'Falha de conexão com o catálogo externo.',
    });
  }
});

// -----------------------------------------------------------------------------
// Verified Video Game Character Cast Lookup (Wikidata SPARQL, zero private keys)
// -----------------------------------------------------------------------------

const WIKIDATA_SPARQL_URL = 'https://query.wikidata.org/sparql';
const WIKIDATA_USER_AGENT = 'GameVaultApp/1.0 (personal-game-archive)';
const CAST_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CAST_CACHE_MAX_SIZE = 300;

interface CastMemberPayload {
  id: string;
  character: string;
  actor: string;
  performanceType: 'voz' | 'mocap' | 'voz_e_mocap' | 'live_action' | 'imagem' | 'elenco';
  language: string | null;
  source: 'wikidata';
  isMain: boolean;
}

interface CastCacheEntry {
  expiresAt: number;
  data: {
    available: boolean;
    source: 'wikidata' | null;
    sourceUrl: string | null;
    matchedTitle: string | null;
    matchedYear: number | null;
    cast: CastMemberPayload[];
  };
}

const castCache = new Map<string, CastCacheEntry>();

const GENERIC_CREATURE_ROLES = new Set([
  'clickers',
  'clicker',
  'runners',
  'runner',
  'bloaters',
  'bloater',
  'stalkers',
  'shamblers',
  'additional voices',
  'various',
  'zombies',
  'guards',
  'soldiers',
  'narrator',
  'announcer',
  'crowd',
]);

function normalizeTitleForMatch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[:\-–—'".,!?()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeSparqlString(value: string): string {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .trim();
}

function isWikidataQid(value: string): boolean {
  return /^Q\d+$/.test(value.trim());
}

function mapPerformanceType(
  prop: string,
  roleLabel?: string
): CastMemberPayload['performanceType'] {
  const role = (roleLabel ?? '').toLowerCase();
  const hasVoice = role.includes('voice');
  const hasMocap = role.includes('motion capture') || role.includes('performance capture');
  const hasLiveAction = role.includes('live action') || role.includes('live-action');
  const hasLikeness = role.includes('likeness') || role.includes('model');

  if (hasVoice && hasMocap) return 'voz_e_mocap';
  if (hasMocap) return 'mocap';
  if (hasLiveAction) return 'live_action';
  if (hasLikeness && !hasVoice) return 'imagem';
  if (prop === 'P725' || hasVoice) return 'voz';
  return 'elenco';
}

app.get('/api/cast', async (req, res) => {
  const rawTitle = typeof req.query.title === 'string' ? req.query.title.trim() : '';
  if (!rawTitle || rawTitle.length > 140) {
    res.status(400).json({
      available: false,
      source: null,
      sourceUrl: null,
      matchedTitle: null,
      matchedYear: null,
      cast: [],
    });
    return;
  }

  const rawYear =
    typeof req.query.year === 'string' ? Number.parseInt(req.query.year, 10) : NaN;
  const targetYear =
    Number.isFinite(rawYear) && rawYear >= 1950 && rawYear <= 2100 ? rawYear : null;

  const normTarget = normalizeTitleForMatch(rawTitle);
  const cacheKey = `${normTarget}::${targetYear ?? 'any'}`;
  const cached = castCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.json(cached.data);
    return;
  }

  const safeSearch = escapeSparqlString(rawTitle);
  const sparql = `
    SELECT DISTINCT ?game ?gameLabel (MIN(YEAR(?date)) AS ?releaseYear) ?prop ?actorLabel ?charLabel ?charLinks ?roleLabel ?langLabel WHERE {
      SERVICE wikibase:mwapi {
        bd:serviceParam wikibase:api "EntitySearch" .
        bd:serviceParam wikibase:endpoint "www.wikidata.org" .
        bd:serviceParam mwapi:search "${safeSearch}" .
        bd:serviceParam mwapi:language "en" .
        bd:serviceParam mwapi:limit "12" .
        ?game wikibase:apiOutputItem mwapi:item .
      }
      ?game wdt:P31/wdt:P279* wd:Q7889 .
      OPTIONAL { ?game wdt:P577 ?date . }
      {
        ?game p:P725 ?stmt .
        BIND("P725" AS ?prop)
        ?stmt ps:P725 ?actor .
        ?stmt pq:P453 ?char .
        OPTIONAL { ?stmt pq:P2868 ?role . }
        OPTIONAL { ?stmt pq:P407 ?lang . }
      } UNION {
        ?game p:P161 ?stmt .
        BIND("P161" AS ?prop)
        ?stmt ps:P161 ?actor .
        ?stmt pq:P453 ?char .
        OPTIONAL { ?stmt pq:P2868 ?role . }
        OPTIONAL { ?stmt pq:P407 ?lang . }
      }
      OPTIONAL { ?char wikibase:sitelinks ?charLinks . }
      FILTER NOT EXISTS { ?stmt wikibase:rank wikibase:DeprecatedRank . }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en,pt,es,fr,de,pl,mul". }
    }
    GROUP BY ?game ?gameLabel ?prop ?actorLabel ?charLabel ?charLinks ?roleLabel ?langLabel
    ORDER BY DESC(?charLinks)
    LIMIT 60
  `;

  try {
    const sparqlUrl = new URL(WIKIDATA_SPARQL_URL);
    sparqlUrl.searchParams.set('format', 'json');
    sparqlUrl.searchParams.set('query', sparql);

    const response = await fetch(sparqlUrl.toString(), {
      headers: {
        Accept: 'application/sparql-results+json',
        'User-Agent': WIKIDATA_USER_AGENT,
      },
      signal: AbortSignal.timeout(9000),
    });

    if (!response.ok) {
      res.status(502).json({
        available: false,
        source: null,
        sourceUrl: null,
        matchedTitle: null,
        matchedYear: null,
        cast: [],
      });
      return;
    }

    const payload = (await response.json()) as {
      results?: {
        bindings?: Array<Record<string, { value?: string }>>;
      };
    };

    const bindings = payload.results?.bindings ?? [];
    const grouped = new Map<
      string,
      {
        qid: string;
        label: string;
        year: number | null;
        score: number;
        rows: Array<{
          character: string;
          actor: string;
          prop: string;
          role: string;
          lang: string | null;
          links: number;
        }>;
      }
    >();

    for (const b of bindings) {
      const gameUri = b.game?.value ?? '';
      const qid = gameUri.split('/').pop() ?? '';
      if (!qid || !isWikidataQid(qid)) continue;

      const label = (b.gameLabel?.value ?? '').trim();
      if (!label || isWikidataQid(label)) continue;

      const yearRaw = b.releaseYear?.value ? Number.parseInt(b.releaseYear.value, 10) : NaN;
      const year = Number.isFinite(yearRaw) ? yearRaw : null;

      const character = (b.charLabel?.value ?? '').trim();
      const actor = (b.actorLabel?.value ?? '').trim();
      if (!character || !actor || isWikidataQid(character) || isWikidataQid(actor)) continue;
      if (GENERIC_CREATURE_ROLES.has(character.toLowerCase())) continue;

      let entry = grouped.get(qid);
      if (!entry) {
        const normLabel = normalizeTitleForMatch(label);
        const exactTitle = normLabel === normTarget;
        const yearMatches =
          targetYear !== null && year !== null && Math.abs(year - targetYear) <= 1;
        // Strict anti-confusion guard: never accept unrelated games/spin-offs
        if (!exactTitle) continue;
        if (targetYear !== null && year !== null && !yearMatches) continue;

        let score = 100;
        if (targetYear !== null && year === targetYear) score += 80;
        else if (yearMatches) score += 40;

        entry = { qid, label, year, score, rows: [] };
        grouped.set(qid, entry);
      }

      const linksVal = b.charLinks?.value ? Number.parseInt(b.charLinks.value, 10) : 0;
      entry.rows.push({
        character,
        actor,
        prop: b.prop?.value ?? 'P725',
        role: (b.roleLabel?.value ?? '').trim(),
        lang: b.langLabel?.value && !isWikidataQid(b.langLabel.value) ? b.langLabel.value : null,
        links: Number.isFinite(linksVal) ? linksVal : 0,
      });
    }

    const best = Array.from(grouped.values()).sort((a, b) => b.score - a.score)[0];

    if (!best || best.rows.length === 0) {
      const emptyResult: CastCacheEntry['data'] = {
        available: false,
        source: null,
        sourceUrl: null,
        matchedTitle: null,
        matchedYear: null,
        cast: [],
      };
      if (castCache.size >= CAST_CACHE_MAX_SIZE) {
        const oldest = castCache.keys().next().value;
        if (oldest) castCache.delete(oldest);
      }
      castCache.set(cacheKey, { expiresAt: Date.now() + CAST_CACHE_TTL_MS, data: emptyResult });
      res.json(emptyResult);
      return;
    }

    // Sort by character prominence (Wikidata sitelinks), then deduplicate character+actor
    best.rows.sort((a, b) => b.links - a.links);
    const seen = new Set<string>();
    const cast: CastMemberPayload[] = [];
    const maxLinks = best.rows[0]?.links ?? 0;

    for (const row of best.rows) {
      const dedupeKey = `${normalizeTitleForMatch(row.character)}::${normalizeTitleForMatch(row.actor)}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const isMain =
        cast.length < 3 ||
        (maxLinks >= 8 && row.links >= Math.max(8, Math.floor(maxLinks * 0.4)));

      cast.push({
        id: `wd-${best.qid}-${cast.length}`,
        character: row.character,
        actor: row.actor,
        performanceType: mapPerformanceType(row.prop, row.role),
        language: row.lang,
        source: 'wikidata',
        isMain,
      });

      if (cast.length >= 12) break;
    }

    const result: CastCacheEntry['data'] = {
      available: cast.length > 0,
      source: cast.length > 0 ? 'wikidata' : null,
      sourceUrl: cast.length > 0 ? `https://www.wikidata.org/wiki/${best.qid}` : null,
      matchedTitle: best.label,
      matchedYear: best.year,
      cast,
    };

    if (castCache.size >= CAST_CACHE_MAX_SIZE) {
      const oldest = castCache.keys().next().value;
      if (oldest) castCache.delete(oldest);
    }
    castCache.set(cacheKey, { expiresAt: Date.now() + CAST_CACHE_TTL_MS, data: result });
    res.json(result);
  } catch {
    res.status(502).json({
      available: false,
      source: null,
      sourceUrl: null,
      matchedTitle: null,
      matchedYear: null,
      cast: [],
    });
  }
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GAME VAULT server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
