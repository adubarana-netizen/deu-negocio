/**

 * Proxy Cloudflare Workers AI → Stable Diffusion XL (1:1 comercial)

 * POST /  body: { "prompt": "..." }  → image/png

 *

 * Segurança: exige Authorization: Bearer <AI_WORKER_SECRET>

 * Rate limit por IP. CORS restrito.

 */



const MODEL = '@cf/stabilityai/stable-diffusion-xl-base-1.0';

const IMAGE_WIDTH = 1024;

const IMAGE_HEIGHT = 1024;

const RATE_WINDOW_MS = 60_000;

const RATE_MAX = 30;



/** ip -> { count, start } */

const rateMap = new Map();



const PROMPT_FIXED_SUFFIX =

  ', professional food photography, served on a table, placed on a rustic wooden table, restaurant background, highly detailed, photorealistic, studio dramatic lighting, depth of field, 8k resolution, commercial shot';



const PROMPT_NO_CLAUSE = '--no floating objects';



const NEGATIVE_PROMPT =

  'floating objects, objects floating in the air, levitating, suspended in midair, flying product, food floating, no table, empty void, white void, cutout, isolated object without surface, blurry, low quality, watermark, text overlay, deformed, ugly, cartoon, anime, illustration, 3d render';



const AUTO_MARKERS = [

  'professional food photography',

  'professional commercial photography',

  'served on a table',

  'placed on a rustic wooden table',

];



function corsHeaders(env, request) {

  const allowed = String(env.CORS_ORIGINS || '')

    .split(',')

    .map((s) => s.trim())

    .filter(Boolean);

  const origin = request.headers.get('Origin') || '';

  let allow = 'null';

  if (!allowed.length) {

    // Sem lista: só backend (sem Origin) ou same-origin — não abre para *

    allow = origin || 'null';

  } else if (allowed.includes('*')) {

    allow = origin || '*';

  } else if (origin && allowed.includes(origin)) {

    allow = origin;

  }

  return {

    'Access-Control-Allow-Origin': allow,

    'Access-Control-Allow-Methods': 'POST, OPTIONS',

    'Access-Control-Allow-Headers': 'Content-Type, Authorization',

    Vary: 'Origin',

  };

}



function clientIp(request) {

  return (

    request.headers.get('CF-Connecting-IP') ||

    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||

    'unknown'

  );

}



function rateOk(ip) {

  const now = Date.now();

  const row = rateMap.get(ip);

  if (!row || now - row.start > RATE_WINDOW_MS) {

    rateMap.set(ip, { count: 1, start: now });

    return true;

  }

  if (row.count >= RATE_MAX) return false;

  row.count += 1;

  return true;

}



function authorized(request, env) {

  const secret = String(env.AI_WORKER_SECRET || '').trim();

  if (!secret) return false;

  const header = request.headers.get('Authorization') || '';

  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

  return token && token === secret;

}



export default {

  async fetch(request, env) {

    const CORS = corsHeaders(env, request);



    if (request.method === 'OPTIONS') {

      return new Response(null, { status: 204, headers: CORS });

    }



    if (request.method !== 'POST') {

      return json({ error: 'Método não permitido' }, 405, CORS);

    }



    if (!authorized(request, env)) {

      return json({ error: 'Não autorizado' }, 401, CORS);

    }



    const ip = clientIp(request);

    if (!rateOk(ip)) {

      return json({ error: 'Rate limit excedido' }, 429, CORS);

    }



    if (!env.AI) {

      return json({ error: 'Binding AI não configurado neste Worker' }, 500, CORS);

    }



    let rawPrompt = '';

    let width = IMAGE_WIDTH;

    let height = IMAGE_HEIGHT;

    let clientNegative = '';

    try {

      const body = await request.json();

      rawPrompt = String(body?.prompt || '').trim();

      clientNegative = String(body?.negative_prompt || '').trim();

      const w = Number(body?.width);

      const h = Number(body?.height);

      if ((w === 512 || w === 1024) && w === h) {

        width = w;

        height = h;

      }

    } catch {

      return json({ error: 'JSON inválido' }, 400, CORS);

    }



    if (rawPrompt.length < 3) {

      return json({ error: 'Descreva a imagem com mais detalhes' }, 400, CORS);

    }

    if (rawPrompt.length > 1200) {

      return json({ error: 'Descrição muito longa' }, 400, CORS);

    }



    const engineered = buildCommercialPrompt(rawPrompt);

    const negative = mergeNegatives(clientNegative, engineered.negativePrompt);



    try {

      const result = await env.AI.run(MODEL, {

        prompt: engineered.prompt,

        negative_prompt: negative,

        width,

        height,

      });



      if (result instanceof ReadableStream) {

        return new Response(result, {

          status: 200,

          headers: { ...CORS, 'Content-Type': 'image/png' },

        });

      }



      if (result instanceof ArrayBuffer || ArrayBuffer.isView(result)) {

        return new Response(result, {

          status: 200,

          headers: { ...CORS, 'Content-Type': 'image/png' },

        });

      }



      if (result && typeof result === 'object' && result.image) {

        const bin = Uint8Array.from(atob(result.image), (c) => c.charCodeAt(0));

        return new Response(bin, {

          status: 200,

          headers: { ...CORS, 'Content-Type': 'image/png' },

        });

      }



      return json({ error: 'Resposta inesperada da Workers AI' }, 502, CORS);

    } catch (err) {

      return json(

        {

          error: 'Falha na Cloudflare Workers AI',

          detail: String(err?.message || err).slice(0, 400),

        },

        502,

        CORS

      );

    }

  },

};



function buildCommercialPrompt(raw) {

  const userText = extractUserText(raw);

  const assembled = `${userText}${PROMPT_FIXED_SUFFIX} ${PROMPT_NO_CLAUSE}`;

  const prompt = assembled.replace(/\s*--no\s+[\w\s,.-]+$/i, '').trim();

  const noTerms = parseNoClause(assembled);

  return {

    assembled,

    prompt,

    negativePrompt: mergeNegatives(NEGATIVE_PROMPT, noTerms),

  };

}



function extractUserText(raw) {

  let text = String(raw || '').trim();

  text = text.replace(/\s*--no\s+[\w\s,.-]+$/i, '').trim();

  for (const marker of AUTO_MARKERS) {

    const idx = text.toLowerCase().indexOf(marker.toLowerCase());

    if (idx > 0) {

      text = text.slice(0, idx).replace(/[,\s]+$/g, '').trim();

      break;

    }

  }

  return text || String(raw || '').trim();

}



function parseNoClause(assembled) {

  const m = String(assembled).match(/--no\s+(.+)$/i);

  return m ? m[1].trim() : 'floating objects';

}



function mergeNegatives(...parts) {

  const seen = new Set();

  const out = [];

  for (const part of parts) {

    String(part || '')

      .split(',')

      .map((s) => s.trim())

      .filter(Boolean)

      .forEach((term) => {

        const key = term.toLowerCase();

        if (!seen.has(key)) {

          seen.add(key);

          out.push(term);

        }

      });

  }

  return out.join(', ');

}



function json(obj, status = 200, cors = {}) {

  return new Response(JSON.stringify(obj), {

    status,

    headers: { ...cors, 'Content-Type': 'application/json' },

  });

}


