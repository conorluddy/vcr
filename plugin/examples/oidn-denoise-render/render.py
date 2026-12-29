"""Render the test room with Mitsuba: eight 4-sample frames, two independent references, and controls."""
import mitsuba as mi
import numpy as np
from PIL import Image, ImageDraw, ImageFont

mi.set_variant("scalar_rgb")
T = mi.ScalarTransform4f
W, H = 192, 128


def wall_texture():
    """Lettering and thin lines: detail that only an albedo guide can tell from noise."""
    image = Image.new("RGB", (640, 400), (200, 196, 186))
    draw = ImageDraw.Draw(image)
    y = 6
    for size, text in ((66, "VCR DENOISE"), (50, "forty path traced"), (40, "thirty samples of light"), (32, "small letters on a wall")):
        draw.text((130, y), text, fill=(40, 50, 90), font=ImageFont.load_default(size=size))
        y += size + 14
    for i in range(40):
        draw.line((130 + i * 12, y + 8, 130 + i * 12, 290), fill=(150, 40, 30), width=2 + i // 10)
    return image


def floor_texture():
    image = Image.new("RGB", (512, 512), (150, 140, 120))
    draw = ImageDraw.Draw(image)
    for i in range(16):
        for j in range(i % 2, 16, 2):
            draw.rectangle((i * 32, j * 32, i * 32 + 31, j * 32 + 31), fill=(120, 105, 85))
    return image


def textured(image):
    pixels = np.array(image.transpose(Image.Transpose.FLIP_TOP_BOTTOM))
    return {"type": "diffuse", "reflectance": {"type": "bitmap", "bitmap": mi.Bitmap(pixels), "raw": False}}


def matte(*rgb):
    return {"type": "diffuse", "reflectance": {"type": "rgb", "value": list(rgb)}}


def lamp(*rgb):
    return {"type": "area", "radiance": {"type": "rgb", "value": list(rgb)}}


def room(pixel_filter="box"):
    wall = T().translate
    return mi.load_dict({
        "type": "scene",
        "integrator": {"type": "aov", "aovs": "albedo:albedo,normal:sh_normal", "image": {"type": "path", "max_depth": 5}},
        "sensor": {
            "type": "perspective", "fov": 45,
            "to_world": T().look_at([0, 1.3, 4.2], [0, 0.95, 0], [0, 1, 0]),
            "film": {"type": "hdrfilm", "width": W, "height": H, "pixel_format": "rgb", "rfilter": {"type": pixel_filter}},
        },
        "floor": {"type": "rectangle", "to_world": T().rotate([1, 0, 0], -90).scale([2.4, 2.6, 1]), "bsdf": textured(floor_texture())},
        "back": {"type": "rectangle", "to_world": wall([0, 1.5, -1.6]).scale([2.4, 1.5, 1]), "bsdf": textured(wall_texture())},
        "left": {"type": "rectangle", "to_world": wall([-2.4, 1.5, 0]).rotate([0, 1, 0], 90).scale([2.6, 1.5, 1]), "bsdf": matte(0.6, 0.1, 0.08)},
        "right": {"type": "rectangle", "to_world": wall([2.4, 1.5, 0]).rotate([0, 1, 0], -90).scale([2.6, 1.5, 1]), "bsdf": matte(0.1, 0.4, 0.45)},
        "ceiling": {"type": "rectangle", "to_world": wall([0, 3, 0]).rotate([1, 0, 0], 90).scale([2.4, 2.6, 1]), "bsdf": matte(0.7, 0.7, 0.7)},
        "ball": {"type": "sphere", "center": [-1.0, 0.5, 0.3], "radius": 0.5, "bsdf": matte(0.75, 0.55, 0.2)},
        "metal": {"type": "sphere", "center": [1.05, 0.45, 0.6], "radius": 0.45, "bsdf": {"type": "roughconductor", "alpha": 0.15}},
        "bulb": {"type": "sphere", "center": [0.15, 0.18, 0.9], "radius": 0.18, "emitter": lamp(9, 7, 4.5)},
        "panel": {"type": "rectangle", "to_world": wall([0.6, 2.98, 0.4]).rotate([1, 0, 0], 90).scale([0.5, 0.3, 1]), "emitter": lamp(14, 14, 15)},
    })


def render(scene, spp, seed):
    """Colour, albedo and normal, three channels each: the film drops alpha, although aov_names() lists it."""
    pixels = np.array(mi.render(scene, spp=spp, seed=seed))
    assert pixels.shape == (H, W, 9), pixels.shape
    return pixels


if __name__ == "__main__":
    scene, blurred = room(), room("gaussian")
    np.savez(
        "output/renders.npz",
        frames=np.stack([render(scene, 4, seed) for seed in range(1, 9)]),
        reference_a=render(scene, 96, 1001),
        reference_b=render(scene, 96, 1002),
        raw32=render(scene, 32, 2001),
        gaussian=render(blurred, 4, 1),
        gaussian2=render(blurred, 4, 2),
    )
    # The same image written by Mitsuba, to check this fixture's own PFM code against.
    first = np.load("output/renders.npz")["frames"][0][..., :3]
    mi.Bitmap(first).write("output/tmp/mitsuba.pfm")
