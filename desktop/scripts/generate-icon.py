"""Generate DARK AI icon.png/icon.ico (run in CI before electron-builder)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

out = Path(__file__).resolve().parent.parent / "assets"
out.mkdir(parents=True, exist_ok=True)
size = 512
img = Image.new("RGBA", (size, size), (5, 5, 12, 255))
d = ImageDraw.Draw(img)
d.rounded_rectangle([24, 24, size-24, size-24], radius=96, outline=(0, 245, 255, 255), width=14)
d.ellipse([116, 116, size-116, size-116], outline=(180, 0, 255, 255), width=10)
try:
    font = ImageFont.truetype("arial.ttf", 300)
except Exception:
    font = ImageFont.load_default()
d.text((size/2, size/2), "D", fill=(255, 255, 255, 255), font=font, anchor="mm")
img.save(out / "icon.png")
img.save(out / "icon.ico", sizes=[(16,16),(32,32),(48,48),(64,64),(128,128),(256,256)])
print("icons generated", out)
