// Draws pictures through a running ComfyUI server and saves them in art/output/<name>/.
// Usage: node art/generate.mjs <name[,name...]> [count] [firstSeed]
// Server: COMFY_URL (default http://127.0.0.1:8188). Pictures that already exist are skipped, so a stopped run can go on.
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROMPTS } from './prompts.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const server = process.env.COMFY_URL ?? 'http://127.0.0.1:8188';
const [names = '', count = '1', firstSeed = '1001'] = process.argv.slice(2);

async function upload(path) {
  const form = new FormData();
  form.append('image', new Blob([await readFile(join(here, path))]), basename(path));
  form.append('overwrite', 'true');
  const res = await fetch(`${server}/api/upload/image`, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
  return (await res.json()).name;
}

/** init redraws an existing picture at the asked size; denoise sets how much of it may change. */
const workflow = ({ positive, negative, width, height, denoise = 0.45 }, seed, init) => ({
  model: { class_type: 'UNETLoader', inputs: { unet_name: 'anima-aesthetic-v1.1.safetensors', weight_dtype: 'default' } },
  clip: { class_type: 'CLIPLoader', inputs: { clip_name: 'qwen_3_06b_base.safetensors', type: 'stable_diffusion', device: 'default' } },
  vae: { class_type: 'VAELoader', inputs: { vae_name: 'qwen_image_vae.safetensors' } },
  pos: { class_type: 'CLIPTextEncode', inputs: { text: positive, clip: ['clip', 0] } },
  neg: { class_type: 'CLIPTextEncode', inputs: { text: negative, clip: ['clip', 0] } },
  ...(init
    ? {
        source: { class_type: 'LoadImage', inputs: { image: init } },
        sized: { class_type: 'ImageScale', inputs: { image: ['source', 0], upscale_method: 'lanczos', width, height, crop: 'disabled' } },
        latent: { class_type: 'VAEEncode', inputs: { pixels: ['sized', 0], vae: ['vae', 0] } },
      }
    : { latent: { class_type: 'EmptyLatentImage', inputs: { width, height, batch_size: 1 } } }),
  sample: {
    class_type: 'KSampler',
    inputs: {
      seed, steps: 30, cfg: 4, sampler_name: 'er_sde', scheduler: 'simple', denoise: init ? denoise : 1,
      model: ['model', 0], positive: ['pos', 0], negative: ['neg', 0], latent_image: ['latent', 0],
    },
  },
  decode: { class_type: 'VAEDecode', inputs: { samples: ['sample', 0], vae: ['vae', 0] } },
  // A preview lands in the server's temp folder, so nothing piles up outside this project.
  save: { class_type: 'PreviewImage', inputs: { images: ['decode', 0] } },
});

const jobs = [];
for (const name of names.split(',')) {
  const prompt = PROMPTS[name];
  if (!prompt) throw new Error(`No prompt called "${name}". Known: ${Object.keys(PROMPTS).join(', ')}`);
  const init = prompt.init ? await upload(prompt.init) : undefined;
  for (let i = 0; i < Number(count); i++) {
    const seed = Number(firstSeed) + i;
    const file = join(here, 'output', name, `${name}-${seed}.png`);
    if (await access(file).then(() => true, () => false)) { console.log(`have ${name}-${seed}`); continue; }
    const res = await fetch(`${server}/api/prompt`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: workflow(prompt, seed, init) }),
    });
    const queued = await res.json();
    if (!res.ok) throw new Error(`ComfyUI rejected ${name}: ${JSON.stringify(queued)}`);
    jobs.push({ name, seed, file, id: queued.prompt_id });
  }
}

let last = Date.now();
for (const job of jobs) {
  for (;;) {
    const done = (await (await fetch(`${server}/api/history/${job.id}`)).json())[job.id];
    if (done?.status?.status_str === 'error') throw new Error(`${job.name}-${job.seed} failed: ${JSON.stringify(done.status.messages.at(-1))}`);
    if (done?.outputs?.save) {
      const data = await fetch(`${server}/api/view?${new URLSearchParams(done.outputs.save.images[0])}`);
      await mkdir(dirname(job.file), { recursive: true });
      await writeFile(job.file, Buffer.from(await data.arrayBuffer()));
      console.log(`${job.name}-${job.seed} ${((Date.now() - last) / 1000).toFixed(0)} s`);
      last = Date.now();
      break;
    }
    await new Promise((r) => setTimeout(r, 700));
  }
}
