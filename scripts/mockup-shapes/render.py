"""Luz, materiales y render de las 84 formas 3D del estudio de mockups.

La geometría está en ``models.py``. Se lanza con Blender, sin ventana:

    blender -b --factory-startup -P scripts/mockup-shapes/render.py -- \\
        --out CARPETA [--set glass,chrome] [--only cube,ring] [--size 1200] [--samples 256]

Cada juego tiene su propio plató: una esfera de luz pintada aquí mismo, con un cielo en
degradado y paneles suaves como los de un estudio de fotografía. En estas piezas el color
es sobre todo lo que se refleja o se ve a través, así que el plató es medio material.
"""
from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bpy
import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from models import POSES, SETS, build  # noqa: E402

# ---------------------------------------------------------------------------
# Plató
# ---------------------------------------------------------------------------

SKY = (1024, 512)


def rgb(code: str) -> np.ndarray:
    """Color web pasado a luz lineal, que es con lo que calcula el render."""
    c = np.array([int(code[i : i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def _smooth(edge0, edge1, x):
    t = np.clip((x - edge0) / (edge1 - edge0), 0, 1)
    return t * t * (3 - 2 * t)


def _directions():
    """Hacia dónde mira cada punto de una imagen equirrectangular de Blender."""
    w, h = SKY
    turn = -((np.arange(w) + 0.5) / w - 0.5) * 2 * math.pi
    rise = ((np.arange(h) + 0.5) / h - 0.5) * math.pi
    turn, rise = np.meshgrid(turn, rise)
    return np.stack([np.cos(rise) * np.cos(turn), np.cos(rise) * np.sin(turn), np.sin(rise)], axis=-1)


def _aim(azimuth, elevation):
    """Dirección a partir del ángulo respecto a la cámara (0 detrás de ella, 90 a la derecha, 180 enfrente)."""
    a, e = math.radians(azimuth), math.radians(elevation)
    return np.array([math.cos(e) * math.sin(a), -math.cos(e) * math.cos(a), math.sin(e)])


def studio(sky, panels):
    """Pinta el plató.

    sky     pares (altura de -1 a 1, color, fuerza), de abajo arriba
    panels  (ángulo, altura en grados, ancho, alto, color, fuerza, borde), con las medidas
            como tangentes: 1 son 45° a cada lado del centro
    """
    d = _directions()
    height = d[..., 2]
    marks = [s[0] for s in sky]
    tones = np.array([rgb(s[1]) * s[2] for s in sky])
    light = np.stack([np.interp(height, marks, tones[:, k]) for k in range(3)], axis=-1)
    for azimuth, elevation, width, tall, color, power, edge in panels:
        ahead = _aim(azimuth, elevation)
        side = np.cross(ahead, [0, 0, 1])
        side /= np.linalg.norm(side)
        up = np.cross(side, ahead)
        depth = d @ ahead
        with np.errstate(divide="ignore", invalid="ignore"):
            x, y = np.abs(d @ side / depth) - width, np.abs(d @ up / depth) - tall
        # Distancia al borde de un rectángulo de esquinas redondas.
        gap = np.hypot(np.maximum(x + edge, 0), np.maximum(y + edge, 0)) + np.minimum(np.maximum(x, y) + edge, 0) - edge
        mask = np.where(depth > 0.02, 1 - _smooth(-edge, edge * 0.25, gap), 0)[..., None]
        light = light * (1 - mask) + rgb(color) * power * mask
    return light


def light_world(pixels):
    image = bpy.data.images.new("plato", *SKY, float_buffer=True, is_data=True)
    image.pixels.foreach_set(np.concatenate([pixels, np.ones((*pixels.shape[:2], 1))], axis=-1).astype(np.float32).ravel())
    world = bpy.context.scene.world or bpy.data.worlds.new("plato")
    bpy.context.scene.world = world
    tree = world.node_tree
    tree.nodes.clear()
    sky = tree.nodes.new("ShaderNodeTexEnvironment")
    sky.image = image
    sky.interpolation = "Cubic"
    back = tree.nodes.new("ShaderNodeBackground")
    out = tree.nodes.new("ShaderNodeOutputWorld")
    tree.links.new(sky.outputs["Color"], back.inputs["Color"])
    tree.links.new(back.outputs["Background"], out.inputs["Surface"])


# ---------------------------------------------------------------------------
# Materiales
# ---------------------------------------------------------------------------


class Paint:
    """Un material con lo justo para escribirlo en pocas líneas."""

    def __init__(self, name, **values):
        self.material = bpy.data.materials.new(name)
        self.tree = self.material.node_tree
        self.tree.nodes.clear()
        self.surface = self.node("BsdfPrincipled")
        out = self.node("OutputMaterial")
        self.tree.links.new(self.surface.outputs[0], out.inputs["Surface"])
        self.set(**values)

    def node(self, kind, **options):
        node = self.tree.nodes.new(f"ShaderNode{kind}")
        for key, value in options.items():
            setattr(node, key, value)
        return node

    def set(self, **values):
        for name, value in values.items():
            socket = self.surface.inputs[name.replace("_", " ")]
            if isinstance(value, str):
                value = (*rgb(value), 1)
            if hasattr(value, "is_output"):
                self.tree.links.new(value, socket)
            else:
                socket.default_value = value

    def ramp(self, factor, stops):
        ramp = self.node("ValToRGB")
        ramp.color_ramp.interpolation = "EASE"
        marks = ramp.color_ramp.elements
        while len(marks) < len(stops):
            marks.new(0.5)
        for mark, (at, color) in zip(marks, stops):
            mark.position, mark.color = at, (*rgb(color), 1)
        self.tree.links.new(factor, ramp.inputs["Fac"])
        return ramp.outputs["Color"]

    def across(self, direction):
        """De 0 a 1 según se avanza por la pieza, medido en la escena y no en la malla."""
        place = self.node("NewGeometry")
        dot = self.node("VectorMath", operation="DOT_PRODUCT")
        dot.inputs[1].default_value = direction
        self.tree.links.new(place.outputs["Position"], dot.inputs[0])
        scale = self.node("MapRange")
        scale.inputs["From Min"].default_value, scale.inputs["From Max"].default_value = -0.9, 0.9
        self.tree.links.new(dot.outputs["Value"], scale.inputs["Value"])
        return scale.outputs["Result"]

    def bump(self, scale, strength, distance=0.02, detail=3.0):
        noise = self.node("TexNoise")
        noise.inputs["Scale"].default_value, noise.inputs["Detail"].default_value = scale, detail
        coords = self.node("TexCoord")
        self.tree.links.new(coords.outputs["Object"], noise.inputs["Vector"])
        bump = self.node("Bump")
        bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = strength, distance
        self.tree.links.new(noise.outputs[0], bump.inputs["Height"])
        self.set(Normal=bump.outputs["Normal"])


def crystal(name):
    return Paint(name, Base_Color="#e9f1ff", Roughness=0.0, IOR=1.4, Transmission_Weight=1.0, Transmission_Dispersion_Scale=1.0, Transmission_Dispersion_Abbe_Number=9.0, Thin_Film_Thickness=420.0, Thin_Film_IOR=1.7)


def pearl(name):
    return Paint(name, Base_Color="#ffe6f0", Roughness=0.07, IOR=1.36, Transmission_Weight=1.0, Transmission_Dispersion_Scale=1.0, Transmission_Dispersion_Abbe_Number=9.0, Thin_Film_Thickness=640.0, Thin_Film_IOR=1.9, Coat_Weight=1.0, Coat_Roughness=0.02)


CLAY = {
    "knot": "#ff9db4",
    "twist": "#ffc85a",
    "daisy": "#b79cff",
    "snail": "#7fd8c0",
    "plus": "#7fb2ff",
    "pebble": "#ffa983",
    "cursor": "#ff8d8d",
    "dice": "#8cc8ff",
    "meringue": "#ffc2dc",
    "mushroom": "#ffb36b",
    "rainbow": "#c6a3ff",
    "cairn": "#9fd8a4",
}


def clay(name):
    paint = Paint(name, Base_Color=CLAY[name], Roughness=0.62, Subsurface_Weight=0.25, Subsurface_Scale=0.12, Subsurface_Radius=(1.0, 0.55, 0.4), Sheen_Weight=0.25, Sheen_Roughness=0.4)
    paint.bump(scale=5.0, strength=0.1, distance=0.05)
    return paint


def hologram(name):
    return Paint(name, Base_Color="#f4f2ff", Metallic=1.0, Roughness=0.24)


def tube(name):
    paint = Paint(name, Roughness=0.2, Subsurface_Weight=0.2, Subsurface_Scale=0.15, Coat_Weight=1.0, Coat_Roughness=0.04)
    paint.set(Base_Color=paint.ramp(paint.across((0.35, 0, 0.94)), [(0.0, "#ff2f86"), (0.55, "#ff6fb0"), (1.0, "#ffb3d6")]))
    return paint


def vinyl(name):
    paint = Paint(name, Roughness=0.24, Subsurface_Weight=0.12, Subsurface_Scale=0.1, Coat_Weight=1.0, Coat_Roughness=0.05)
    paint.set(Base_Color=paint.ramp(paint.across((0.3, 0, 0.95)), [(0.0, "#ff3b2a"), (0.6, "#ff6a3c"), (1.0, "#ff9a5c")]))
    return paint


def chrome(name):
    return Paint(name, Base_Color="#f6f7fa", Metallic=1.0, Roughness=0.03)


# ---------------------------------------------------------------------------
# Juegos
# ---------------------------------------------------------------------------

LOOKS = {
    "glass": (
        crystal,
        [(-1, "#1a2bd8", 1.0), (-0.35, "#3f6bff", 1.0), (0.1, "#9fd0ff", 1.05), (0.55, "#c9b8ff", 1.0), (1, "#f2f6ff", 1.2)],
        [(-50, 38, 0.5, 0.75, "#ffffff", 5.0, 0.12), (62, 20, 0.16, 0.9, "#ffffff", 4.0, 0.08), (180, -8, 0.9, 0.22, "#0d1cae", 1.0, 0.2), (150, 34, 0.4, 0.35, "#ffb8f2", 1.3, 0.3), (-140, 12, 0.4, 0.5, "#7af0ff", 1.3, 0.3), (0, 80, 0.8, 0.5, "#ffffff", 2.4, 0.3)],
    ),
    "pearl": (
        pearl,
        [(-1, "#f0559a", 0.95), (-0.4, "#ff9cc4", 1.0), (0.05, "#ffe2d6", 1.05), (0.4, "#ffc4e4", 1.0), (0.75, "#cdb4ff", 1.0), (1, "#ffffff", 1.1)],
        [(-48, 40, 0.42, 0.62, "#ffffff", 7.0, 0.1), (64, 22, 0.13, 0.9, "#ffffff", 5.0, 0.06), (172, -14, 0.7, 0.2, "#f76aa8", 0.9, 0.25), (-150, 24, 0.45, 0.4, "#b79bff", 1.05, 0.3), (128, 18, 0.35, 0.45, "#ffd2a8", 1.15, 0.3), (0, -55, 0.7, 0.4, "#ff7db4", 0.9, 0.3)],
    ),
    "clay": (
        clay,
        [(-1, "#c9b9b4", 0.35), (0, "#e8e2e6", 0.5), (1, "#ffffff", 0.75)],
        [(-46, 46, 0.7, 0.7, "#fff6ec", 6.0, 0.3), (78, 14, 0.5, 0.8, "#dfe8ff", 1.6, 0.3), (175, 40, 0.8, 0.3, "#ffffff", 2.2, 0.2)],
    ),
    "hologram": (
        hologram,
        [(-1, "#7a63ff", 0.9), (-0.45, "#5fd0ff", 0.9), (-0.05, "#c8ffe9", 0.95), (0.3, "#fff3b8", 1.0), (0.6, "#ffb1dc", 1.0), (1, "#d9c6ff", 1.1)],
        [(-50, 36, 0.45, 0.6, "#ffffff", 2.6, 0.3), (70, 10, 0.3, 0.9, "#ff8fd0", 1.2, 0.3), (-100, -10, 0.4, 0.6, "#5cf0ff", 1.1, 0.3), (20, -40, 0.6, 0.3, "#8f7bff", 1.0, 0.3), (110, 40, 0.4, 0.4, "#ffe27a", 1.3, 0.3)],
    ),
    "tubes": (
        tube,
        [(-1, "#ff5fa0", 0.45), (0, "#ffd3e4", 0.6), (1, "#ffffff", 0.9)],
        [(-48, 42, 0.5, 0.6, "#ffffff", 7.0, 0.1), (66, 20, 0.14, 0.9, "#ffffff", 4.5, 0.06), (178, 30, 0.9, 0.2, "#ffe3f0", 2.5, 0.15), (0, -60, 0.8, 0.4, "#ff9cc6", 0.8, 0.3)],
    ),
    "inflated": (
        vinyl,
        [(-1, "#ff7a5a", 0.4), (0, "#ffe0d2", 0.55), (1, "#ffffff", 0.85)],
        [(-48, 42, 0.45, 0.6, "#ffffff", 8.0, 0.08), (62, 24, 0.12, 0.9, "#ffffff", 6.0, 0.05), (176, 34, 0.9, 0.18, "#fff1e6", 3.0, 0.12), (0, -62, 0.8, 0.4, "#ffb08a", 0.8, 0.3)],
    ),
    "chrome": (
        chrome,
        [(-1, "#c9d3e6", 0.9), (-0.72, "#8b97ae", 0.8), (-0.42, "#3a4254", 0.7), (-0.2, "#0d0f15", 0.8), (-0.06, "#262c39", 0.8), (0.12, "#dfe7f5", 1.0), (0.42, "#7d8aa3", 0.75), (0.7, "#e4eaf5", 1.0), (1, "#ffffff", 1.1)],
        [(-52, 40, 0.5, 0.6, "#ffffff", 4.0, 0.25), (60, 24, 0.14, 1.0, "#ffffff", 3.5, 0.08), (178, 36, 1.0, 0.2, "#ffffff", 2.4, 0.2), (112, -26, 0.5, 0.16, "#ffffff", 1.5, 0.16), (-112, -32, 0.55, 0.14, "#d5def0", 1.4, 0.14), (20, -46, 0.7, 0.14, "#eef3ff", 1.0, 0.14)],
    ),
}


# ---------------------------------------------------------------------------
# Cámara y render
# ---------------------------------------------------------------------------


def prepare(size, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    cycles = bpy.context.preferences.addons["cycles"].preferences
    cycles.compute_device_type = "OPTIX"
    cycles.get_devices()
    for device in cycles.devices:
        device.use = device.type == "OPTIX"
    scene.cycles.device = "GPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = scene.cycles.transmission_bounces = scene.cycles.glossy_bounces = 16
    # Las piezas de vidrio tapan lo que tengan detrás: dentro se ve su plató.
    scene.cycles.film_transparent_glass = False
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    # Respeta los colores de los materiales, que con AgX salen lavados.
    scene.view_settings.view_transform = "Khronos PBR Neutral"

    # Teleobjetivo: la esfera de radio 1 que envuelve cada pieza llena casi todo el cuadro.
    lens = bpy.data.cameras.new("camara")
    distance = 9.0
    lens.sensor_width = 36
    lens.lens = 18 * 0.97 / math.tan(math.asin(1 / distance))
    camera = bpy.data.objects.new("camara", lens)
    camera.location = (0, -distance, 0)
    camera.rotation_euler = (math.pi / 2, 0, 0)
    scene.collection.objects.link(camera)
    scene.camera = camera
    return scene


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--out", required=True)
    args.add_argument("--set")
    args.add_argument("--only")
    args.add_argument("--size", type=int, default=1200)
    args.add_argument("--samples", type=int, default=256)
    options = args.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    out = Path(options.out)
    out.mkdir(parents=True, exist_ok=True)
    scene = prepare(options.size, options.samples)
    for set_id in options.set.split(",") if options.set else SETS:
        material, sky, panels = LOOKS[set_id]
        light_world(studio(sky, panels))
        for name in options.only.split(",") if options.only else SETS[set_id]:
            piece = build(set_id, name)
            piece.rotation_euler = [math.radians(a) for a in POSES[set_id, name]]
            piece.data.materials.append(material(name).material)
            scene.render.filepath = str(out / f"{set_id}-{name}.png")
            bpy.ops.render.render(write_still=True)
            bpy.data.objects.remove(piece)


if __name__ == "__main__":
    main()
