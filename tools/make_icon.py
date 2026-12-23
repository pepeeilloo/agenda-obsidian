"""Genera web/icon.ico, web/icon.png y web/icon.icns a partir de tools/logo.webp. Solo hace falta para cambiar el logo; necesita Pillow."""
import io
import struct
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

    mac_icon(art)


def full(art, size):
    """El dibujo hasta los bordes: las esquinas se rellenan con el color de al lado."""
    side = BOX[2] - BOX[0]
    img = art.crop(BOX).resize((size, size), Image.LANCZOS)
    src, dst = img.copy().load(), img.load()
    rad = RADIUS * size / side
    for x in range(size):
        for y in range(size):
            cx, cy = min(max(x, rad), size - 1 - rad), min(max(y, rad), size - 1 - rad)
            d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
            if d > rad * 0.95:
                k = rad * 0.95 / d
                dst[x, y] = src[round(cx + (x - cx) * k), round(cy + (y - cy) * k)]
    return img


def mac_icon(art):
    """Dos versiones: con aire alrededor (824 de cada 1024 puntos) y a sangre, que desde macOS 26 recorta el sistema."""
    for name in ("icon.icns", "icon-26.icns"):
        out = b""
        for kind, size in ((b"ic11", 32), (b"ic12", 64), (b"ic07", 128), (b"ic08", 256), (b"ic09", 512)):
            if name == "icon.icns":
                side = round(size * 824 / 1024)
                img = Image.new("RGBA", (size, size))
                img.paste(icon(art, side), ((size - side) // 2,) * 2)
            else:
                img = full(art, size)
            png = io.BytesIO()
            img.save(png, "PNG")
            out += kind + struct.pack(">I", len(png.getvalue()) + 8) + png.getvalue()
        (WEB / name).write_bytes(b"icns" + struct.pack(">I", len(out) + 8) + out)


if __name__ == "__main__":
    main()
    print("Iconos creados")
