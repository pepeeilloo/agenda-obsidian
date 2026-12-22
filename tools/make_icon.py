"""Genera web/icon.ico y web/icon.png a partir de tools/logo.webp. Solo hace falta para cambiar el logo; necesita Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

HERE = Path(__file__).resolve().parent
WEB = HERE.parent / "web"
BOX, RADIUS = (65, 63, 1189, 1187), 260      # el cuadrado redondeado dentro del dibujo; lo de fuera se quita
MARK = (190, 230, 1064, 990)                 # la flor y la estrella


def rounded(size, radius):
    big = Image.new("L", (size * 4, size * 4), 0)
    ImageDraw.Draw(big).rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=radius * 4, fill=255)
    return big.resize((size, size), Image.LANCZOS)


def icon(art, size, zoom=1.0):
    """El logo a un tamaño. Con zoom, la flor ocupa más: en los iconos pequeños no se distinguiría."""
    side = BOX[2] - BOX[0]
    cx, cy = (MARK[0] + MARK[2]) / 2, (MARK[1] + MARK[3]) / 2
    half = side / 2 / zoom
    if zoom == 1:
        crop = art.crop(BOX)
    else:
        crop = art.crop(tuple(round(v) for v in (cx - half, cy - half, cx + half, cy + half)))
    img = crop.resize((size, size), Image.LANCZOS)
    if size <= 48:
        img = ImageEnhance.Contrast(img).enhance(1.18).filter(ImageFilter.UnsharpMask(0.8, 90, 0))
    img = img.convert("RGBA")
    img.putalpha(rounded(size, round(size * RADIUS / side)))
    return img


def main():
    art = Image.open(HERE / "logo.webp").convert("RGB")
    icon(art, 512).save(WEB / "icon.png")
    sizes = {16: 1.28, 20: 1.28, 24: 1.26, 32: 1.22, 40: 1.18, 48: 1.12, 64: 1.06, 128: 1, 256: 1}
    imgs = [icon(art, s, z) for s, z in sizes.items()]
    imgs[-1].save(WEB / "icon.ico", sizes=[(s, s) for s in sizes], append_images=imgs[:-1])


if __name__ == "__main__":
    main()
    print("icon.ico e icon.png creados")
