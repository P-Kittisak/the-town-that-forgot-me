"""Draw other expressions on a finished character by repainting only the face.

The head is cropped, enlarged and redrawn by Anima, then pasted back inside a soft mask,
so hair, clothes and pose stay exactly the same in every expression.

Usage: python art/tools/faces.py art/faces/<who>.json [expression ...]     Server: COMFY_URL (default http://127.0.0.1:8188)
Takes land in art/output/<who>-faces/<expression>-<take>.png, to be chosen from by eye.
"""
import io
import json
import os
import sys
import time
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ART = Path(__file__).resolve().parent.parent
SERVER = os.environ.get("COMFY_URL", "http://127.0.0.1:8188")
BIG = 1024


def call(path, data=None, headers=None):
    with urllib.request.urlopen(urllib.request.Request(SERVER + path, data=data, headers=headers or {}), timeout=60) as res:
        return res.read()


def upload(image, name):
    buf = io.BytesIO()
    image.save(buf, "PNG")
    mark = uuid.uuid4().hex
    body = (
        f'--{mark}\r\nContent-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n'
        f'--{mark}\r\nContent-Disposition: form-data; name="image"; filename="{name}"\r\nContent-Type: image/png\r\n\r\n'
    ).encode() + buf.getvalue() + f"\r\n--{mark}--\r\n".encode()
    return json.loads(call("/api/upload/image", body, {"Content-Type": f"multipart/form-data; boundary={mark}"}))["name"]


def node(kind, **inputs):
    return {"class_type": kind, "inputs": inputs}


def queue(image, prompt, negative, seed, denoise):
    graph = {
        "unet": node("UNETLoader", unet_name="anima-aesthetic-v1.1.safetensors", weight_dtype="default"),
        "clip": node("CLIPLoader", clip_name="qwen_3_06b_base.safetensors", type="stable_diffusion", device="default"),
        "vae": node("VAELoader", vae_name="qwen_image_vae.safetensors"),
        "image": node("LoadImage", image=image),
        "pos": node("CLIPTextEncode", clip=["clip", 0], text=prompt),
        "neg": node("CLIPTextEncode", clip=["clip", 0], text=negative),
        "latent": node("VAEEncode", pixels=["image", 0], vae=["vae", 0]),
        "sample": node("KSampler", model=["unet", 0], positive=["pos", 0], negative=["neg", 0], latent_image=["latent", 0],
                       seed=seed, steps=30, cfg=4.5, sampler_name="er_sde", scheduler="simple", denoise=denoise),
        "decode": node("VAEDecode", samples=["sample", 0], vae=["vae", 0]),
        "save": node("PreviewImage", images=["decode", 0]),
    }
    return json.loads(call("/api/prompt", json.dumps({"prompt": graph}).encode(), {"Content-Type": "application/json"}))["prompt_id"]


def fetch(job):
    while True:
        entry = json.loads(call(f"/api/history/{job}")).get(job)
        if entry and entry["status"]["status_str"] == "error":
            raise SystemExit(f"Drawing failed: {json.dumps(entry['status']['messages'][-1])[:1200]}")
        if entry and "save" in entry["outputs"]:
            info = entry["outputs"]["save"]["images"][0]
            return Image.open(io.BytesIO(call("/api/view?" + urllib.parse.urlencode(info)))).convert("RGB")
        time.sleep(0.6)


def main():
    who = Path(sys.argv[1]).stem
    cfg = json.loads(Path(sys.argv[1]).read_text(encoding="utf8"))
    master = Image.open(ART / cfg["master"]).convert("RGB")
    out = ART / "output" / f"{who}-faces"
    out.mkdir(parents=True, exist_ok=True)
    x, y, size = cfg["crop"]
    crop = master.crop((x, y, x + size, y + size))
    name = upload(crop.resize((BIG, BIG), Image.LANCZOS), f"cwe-{who}-head.png")
    # Drawn four times larger first, so the mask's edge is smooth.
    mask = Image.new("L", (size * 4, size * 4), 0)
    ImageDraw.Draw(mask).polygon([((px - x) * 4, (py - y) * 4) for px, py in cfg["face"]], fill=255)
    mask = mask.resize((size, size), Image.LANCZOS).filter(ImageFilter.GaussianBlur(cfg.get("feather", 3)))

    jobs = []
    for key in sys.argv[2:] or cfg["expressions"]:
        what = cfg["expressions"][key]
        for take in range(cfg.get("takes", 2)):
            job = queue(name, f'{cfg["character"]} {what["prompt"]}', f'{cfg["negative"]}, {what.get("avoid", "")}',
                        cfg.get("seed", 11) + take * 100, what.get("denoise", cfg.get("denoise", 0.55)))
            jobs.append((f"{key}-{take + 1}", job))
    for label, job in jobs:
        new = fetch(job).resize((size, size), Image.LANCZOS)
        done = master.copy()
        done.paste(Image.composite(new, crop, mask), (x, y))
        done.save(out / f"{label}.png")
        print(label, flush=True)


if __name__ == "__main__":
    main()
