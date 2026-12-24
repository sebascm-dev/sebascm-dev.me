"""Fondos abstractos del estudio de mockups: las piezas 3D vistas de muy cerca.

    blender -b --factory-startup -P scripts/mockup-shapes/backdrops.py -- \\
        --out CARPETA [--only 13,14] [--size 2560] [--samples 200]

Usa las piezas de ``models.py`` y los platós y materiales de ``render.py``; aquí solo
se decide qué piezas entran, por dónde se miran y con qué colores. Lo que no se
enfoca se desenfoca con el objetivo de la cámara, no después.
"""
from __future__ import annotations

import argparse
import colorsys
import math
import random
import sys
from pathlib import Path
from typing import NamedTuple

import bpy
from mathutils import Euler, Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from models import build  # noqa: E402
from render import LOOKS, light_world, prepare, rgb, studio  # noqa: E402


def turned(code: str, degrees: float, vivid: float = 1.0) -> str:
    """El mismo color con el tono girado y más o menos saturación."""
    r, g, b = (int(code[i : i + 2], 16) / 255 for i in (1, 3, 5))
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    r, g, b = colorsys.hls_to_rgb((h + degrees / 360) % 1, l, min(1, s * vivid))
    return "#" + "".join(f"{round(c * 255):02x}" for c in (r, g, b))


class Shot(NamedTuple):
    """Una foto: piezas, cámara y color."""

    look: str
    pieces: str
    #: Fondo que se ve entre las piezas, de abajo arriba.
    back: tuple[str, str]
    seed: int = 1
    #: Cuántas piezas; una sola se mira de cerca, varias llenan el cuadro.
    count: int = 1
    #: Ancho de lo que entra en el cuadro, en radios de la pieza.
    frame: float = 1.1
    hue: float = 0.0
    vivid: float = 1.0
    #: Color del metal, para que el cromo sea oro o cobre.
    tint: str | None = None


def backdrop(back):
    """Lo que ve la cámara detrás de las piezas: un degradado, no el plató."""
    tree = bpy.context.scene.world.node_tree
    out = next(n for n in tree.nodes if n.type == "OUTPUT_WORLD")
    light = out.inputs["Surface"].links[0].from_node
    window = tree.nodes.new("ShaderNodeTexCoord")
    split = tree.nodes.new("ShaderNodeSeparateXYZ")
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "EASE"
    for mark, color in zip(ramp.color_ramp.elements, back):
        mark.color = (*rgb(color), 1)
    plain = tree.nodes.new("ShaderNodeBackground")
    path = tree.nodes.new("ShaderNodeLightPath")
    mix = tree.nodes.new("ShaderNodeMixShader")
    tree.links.new(window.outputs["Window"], split.inputs[0])
    tree.links.new(split.outputs["Y"], ramp.inputs["Fac"])
    tree.links.new(ramp.outputs["Color"], plain.inputs["Color"])
    tree.links.new(path.outputs["Is Camera Ray"], mix.inputs[0])
    tree.links.new(light.outputs[0], mix.inputs[1])
    tree.links.new(plain.outputs[0], mix.inputs[2])
    tree.links.new(mix.outputs[0], out.inputs["Surface"])


def paint(shot: Shot, name: str):
    material = LOOKS[shot.look][0](name).material
    if shot.tint:
        next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (*rgb(shot.tint), 1)
    if shot.hue or shot.vivid != 1:
        for node in material.node_tree.nodes:
            colors = [node.inputs["Base Color"]] if node.type == "BSDF_PRINCIPLED" else []
            colors += list(node.color_ramp.elements) if node.type == "VALTORGB" else []
            for item in colors:
                field = "color" if hasattr(item, "position") else "default_value"
                r, g, b, a = getattr(item, field)
                h, l, s = colorsys.rgb_to_hls(r, g, b)
                setattr(item, field, (*colorsys.hls_to_rgb((h + shot.hue / 360) % 1, l, min(1, s * shot.vivid)), a))
    return material


def stage(shot: Shot, scene):
    """Coloca las piezas y la cámara. Todo sale de la semilla."""
    next_ = random.Random(shot.seed)
    names = shot.pieces.split(",")
    models = {}
    for name in names:
        models[name] = build(shot.look, name)
        models[name].data.materials.append(paint(shot, name))
    objects = []
    for i in range(shot.count):
        source = models[names[i % len(names)]]
        piece = source if i < len(names) else source.copy()
        if i >= len(names):
            scene.collection.objects.link(piece)
        piece.rotation_euler = Euler([next_.uniform(0, 2 * math.pi) for _ in range(3)])
        if shot.count > 1:
            # Repartidas en espiral, para que cubran por igual y nada se vea en fila.
            angle = i * 2.39996 + next_.uniform(-0.3, 0.3)
            reach = math.sqrt((i + 0.35) / shot.count) * shot.frame * 0.72
            piece.location = (math.cos(angle) * reach, next_.uniform(-1.1, 1.9), math.sin(angle) * reach * 0.8)
            piece.scale = [next_.uniform(0.62, 1.05)] * 3
        objects.append(piece)

    camera = scene.camera
    lens = camera.data
    lens.lens = 85
    distance = shot.frame * lens.lens / 36
    target = Vector((0, 0, 0)) if shot.count > 1 else Vector((next_.uniform(-0.35, 0.35), 0, next_.uniform(-0.35, 0.35)))
    camera.location = target + Vector((0, -distance - (0 if shot.count > 1 else 0.8), 0))
    camera.rotation_euler = (math.pi / 2, 0, 0)
    lens.dof.use_dof = True
    lens.dof.focus_distance = distance + (0 if shot.count > 1 else 0.05)
    # Muy abierto: de un grupo solo queda nítido lo que está a media distancia.
    lens.dof.aperture_fstop = 0.11 if shot.count > 1 else 0.6
    return objects


#: Los fondos abstractos 1 a 12 los dibuja mockup-backgrounds.mjs; estos van detrás.
FIRST = 13
#: El número de cada una es el de su archivo: las nuevas van al final.
SHOTS: list[Shot] = [
    # Cristal
    Shot("glass", "ring", ("#0b1a8c", "#7fb4ff"), 3, frame=1.5),
    Shot("glass", "ring,pipe,ring", ("#1b2bd8", "#b9d7ff"), 11, 9, 3.2),
    Shot("glass", "ring", ("#062e22", "#7dffc4"), 7, 8, 3.0, hue=-70),
    Shot("glass", "spring,ring", ("#2b0a4d", "#f0a6ff"), 9, 8, 3.0, hue=60),
    Shot("glass", "ring,spring,pipe", ("#7a2c00", "#ffd9a0"), 35, 9, 3.0, hue=172),
    Shot("glass", "gem,prism,cube", ("#04304d", "#a8f0ff"), 41, 10, 3.1, hue=-32),
    # Nácar
    Shot("pearl", "lens", ("#f7a6d6", "#fff4ee"), 6, 10, 3.0),
    Shot("pearl", "hook,capsule", ("#ff9cc6", "#fff1ec"), 8, 9, 3.0),
    Shot("pearl", "trefoil,drop", ("#6f9cff", "#eef4ff"), 12, 9, 3.0, hue=-120),
    # Plastilina
    Shot("clay", "knot,twist,daisy,plus", ("#f6c9d2", "#fff3ea"), 14, 12, 3.4),
    Shot("clay", "twist", ("#ffb84a", "#ffe2a8"), 3, frame=1.3),
    Shot("clay", "snail,pebble", ("#86dcc6", "#e6fff6"), 17, 11, 3.2),
    Shot("clay", "knot", ("#ff8fa8", "#ffd3da"), 6, frame=1.4),
    # Holograma
    Shot("hologram", "ribbon", ("#b79bff", "#fff3d6"), 9, 9, 3.0),
    Shot("hologram", "cone,pleats", ("#4b3dff", "#ffb1dc"), 43, 10, 3.2),
    Shot("hologram", "polyhedron,sparkle", ("#8f7bff", "#e8fbff"), 21, 11, 3.2),
    # Tubos
    Shot("tubes", "links,ess,wave", ("#ff5fa0", "#ffd9e8"), 13, 12, 3.2),
    Shot("tubes", "arch,frame", ("#4423d8", "#b9a6ff"), 19, 12, 3.2, hue=-75),
    Shot("tubes", "ess,links", ("#0a7a5a", "#a9ffd9"), 23, 12, 3.2, hue=180),
    # Inflado
    Shot("inflated", "star,heart", ("#ff5a36", "#ffd2b8"), 15, 12, 3.4),
    Shot("inflated", "cushion,cloud", ("#2b6bff", "#cfe2ff"), 25, 12, 3.4, hue=205),
    # Cromo
    Shot("chrome", "crossing", ("#0a0b10", "#5a6478"), 4, frame=1.4),
    Shot("chrome", "asterisk,moon", ("#0a0b10", "#8d99b0"), 27, 9, 3.2),
    Shot("chrome", "moon", ("#2a1500", "#f0c988"), 37, 10, 3.2, tint="#ffc56a"),
]


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--out", required=True)
    args.add_argument("--only")
    args.add_argument("--size", type=int, default=2560)
    args.add_argument("--samples", type=int, default=200)
    options = args.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    out = Path(options.out)
    out.mkdir(parents=True, exist_ok=True)
    chosen = [int(n) for n in options.only.split(",")] if options.only else range(FIRST, FIRST + len(SHOTS))
    for number in chosen:
        shot = SHOTS[number - FIRST]
        scene = prepare(options.size, options.samples)
        scene.render.resolution_y = options.size * 3 // 4
        scene.render.film_transparent = False
        scene.render.image_settings.color_mode = "RGB"
        _, sky, panels = LOOKS[shot.look]
        light_world(
            studio(
                [(at, turned(color, shot.hue, shot.vivid), power) for at, color, power in sky],
                [(*where, turned(color, shot.hue, shot.vivid), power, edge) for *where, color, power, edge in panels],
            )
        )
        backdrop(shot.back)
        stage(shot, scene)
        scene.render.filepath = str(out / f"abstract-{number}.png")
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
