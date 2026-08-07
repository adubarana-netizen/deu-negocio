/**
 * Cloudflare Workers AI — geração de imagens para anúncios.
 * O client chama a API backend (cota no servidor). Endpoint do Worker NÃO fica no APK.
 */
(function () {
  window.AI_IMAGE_CONFIG = {
    model: '@cf/stabilityai/stable-diffusion-xl-base-1.0',
    width: 1024,
    height: 1024,
    promptFixedSuffix:
      ', professional food photography, served on a table, placed on a rustic wooden table, restaurant background, highly detailed, photorealistic, studio dramatic lighting, depth of field, 8k resolution, commercial shot',
    promptNoClause: '--no floating objects',
    negativePrompt:
      'floating objects, objects floating in the air, levitating, suspended in midair, flying product, food floating, no table, empty void, white void, cutout, isolated object without surface, blurry, low quality, watermark, text overlay, deformed, ugly, cartoon, anime, illustration, 3d render',
    freeLimit: 3,
    packPrice: 1,
    packExtra: 5,
    /** Fallback local só se a API estiver offline e esta flag estiver true */
    useDemoFallback: false,
  };
})();
