"""Modelado de las 84 formas 3D que decoran los mockups del portfolio.

Solo geometría: la luz, los materiales y el render van aparte. Importar el módulo no
toca la escena; cada pieza nace al llamar a ``build(set_id, name)``.

Casi todas salen de una de estas familias, elegida por cómo refleja la superficie:

- tubo barrido por una curva y perfil girado, para lo que tiene sección circular;
- poliedro redondeado, con caras planas de verdad y aristas en arco;
- superficie implícita, para las uniones fundidas;
- almohadillado, un contorno plano que se abomba como una membrana;
- tela inflada, una simulación propia con costuras y arrugas.

Varias llevan normales propias, calculadas y no promediadas. Si después se subdivide o
se deforma la malla, hay que quitárselas (``customdata_custom_splitnormals_clear``).
"""
from __future__ import annotations

import itertools
import math
from typing import NamedTuple

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.geometry import delaunay_2d_cdt

TAU = 2 * math.pi


class Surface(NamedTuple):
    """Malla en bruto: puntos, lotes de caras con igual número de lados y normales.

    Las normales solo se dan cuando la media que calcula Blender no basta: junto a un
    bisel abombaría las caras planas, y en lo implícito dejaría ver la malla.
    """

    points: np.ndarray
    faces: list
    normals: np.ndarray | None = None


# ---------------------------------------------------------------------------
# Curvas
# ---------------------------------------------------------------------------


def _unit(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def _curve(fn, closed=False, samples=20000):
    """Muestrea ``fn(t)``, con t de 0 a 1, tan fino que luego se puede interpolar."""
    t = np.linspace(0, 1, samples, endpoint=not closed)
    return np.stack(np.broadcast_arrays(*fn(t)), axis=-1).astype(float)


def _drive(moves, soften=0.0, heading=0.0, closed=False, samples=20160):
    """Curva plana (XZ) recorrida como en coche: cada tramo es (largo, giro en grados).

    La curvatura se suaviza antes de integrarla: el salto de recta a arco no se ve
    en la silueta, pero corta en seco el reflejo que corre a lo largo de un tubo.
    """
    lengths = np.array([m[0] for m in moves], float)
    turns = np.radians([m[1] for m in moves])
    step = lengths.sum() / samples
    where = np.searchsorted(np.cumsum(lengths), (np.arange(samples) + 0.5) * step)
    bend = (turns / lengths)[np.minimum(where, len(moves) - 1)]
    if soften:
        window = np.hanning(int(soften / step) | 1)
        pad = len(window) // 2
        bend = np.pad(bend, pad, mode="wrap" if closed else "edge")
        bend = np.convolve(bend, window / window.sum(), mode="valid")
    if closed:
        bend *= turns.sum() / (bend.sum() * step)
    angle = math.radians(heading) + (np.cumsum(bend) - bend / 2) * step
    x, z = np.cumsum(np.cos(angle)) * step, np.cumsum(np.sin(angle)) * step
    path = np.stack([x, np.zeros(samples), z], axis=-1)
    if closed:
        return path - path[-1] * np.arange(1, samples + 1)[:, None] / samples
    return np.vstack([np.zeros(3), path])


def _spline(knots, closed=False, samples=12000):
    """Curva que pasa por los puntos dados sin saltos de curvatura (trazador cúbico)."""
    knots = np.asarray(knots, float)
    if closed:
        knots = np.vstack([knots, knots[:1]])
    gap = np.linalg.norm(np.diff(knots, axis=0), axis=1)
    slope = np.diff(knots, axis=0) / gap[:, None]
    system, pull = np.eye(len(knots)), np.zeros_like(knots)
    for i in range(1, len(knots) - 1):
        system[i, i - 1 : i + 2] = gap[i - 1], 2 * (gap[i - 1] + gap[i]), gap[i]
        pull[i] = 6 * (slope[i] - slope[i - 1])
    if closed:
        system[0, -1] = -1
        system[-1, [1, -2, -1]] = gap[0], gap[-1], 2 * (gap[0] + gap[-1])
        pull[-1] = 6 * (slope[0] - slope[-1])
    bend = np.linalg.solve(system, pull)
    mark = np.concatenate([[0], np.cumsum(gap)])
    place = np.linspace(0, mark[-1], samples, endpoint=not closed)
    k = np.clip(np.searchsorted(mark, place, side="right") - 1, 0, len(gap) - 1)
    size = gap[k][:, None]
    ahead = (place - mark[k])[:, None] / size
    behind = 1 - ahead
    lean = (behind**3 - behind) * bend[k] + (ahead**3 - ahead) * bend[k + 1]
    return behind * knots[k] + ahead * knots[k + 1] + lean * size**2 / 6


def _along(path, closed=False):
    """Longitud de la curva y función que da punto y tangente a una distancia dada."""
    loop = np.vstack([path, path[:1]]) if closed else path
    mark = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(loop, axis=0), axis=1))])
    if closed:
        slope = np.roll(path, -1, axis=0) - np.roll(path, 1, axis=0)
        slope = np.vstack([slope, slope[:1]])
    else:
        slope = np.gradient(path, mark, axis=0)
    slope = _unit(slope)

    def at(distance):
        point = np.stack([np.interp(distance, mark, loop[:, k]) for k in range(3)], axis=-1)
        tangent = np.stack([np.interp(distance, mark, slope[:, k]) for k in range(3)], axis=-1)
        return point, _unit(tangent)

    return mark[-1], at


def _tighten(path, nodes=240, steps=4000):
    """Aprieta un nudo: el cordón engorda a longitud fija hasta que todo se toca.

    Devuelve la curva suavizada y el radio al que el cordón se roza consigo mismo. Cada
    paso separa los tramos que se estorban; la misma regla impide doblar más de la cuenta.
    """
    length, at = _along(path, closed=True)
    knot = at(np.arange(nodes) * length / nodes)[0] * nodes / length
    first, second = np.triu_indices(nodes, 2)
    along = np.minimum(second - first, nodes - second + first).astype(float)
    even, thick = np.arange(0, nodes, 2), 2.0
    for step in range(steps):
        # Los pares y los impares por turnos: así cada tramo recupera su largo sin pisar al vecino.
        for i in (even, even + 1, even, even + 1):
            j = (i + 1) % nodes
            gap = knot[j] - knot[i]
            size = np.linalg.norm(gap, axis=1, keepdims=True)
            gap *= (size - 1) / (2 * size)
            knot[i] += gap
            knot[j] -= gap
        if step % 8 == 0:
            close = np.linalg.norm(knot[first] - knot[second], axis=1) < 1.35 * thick
            a, b, reach = first[close], second[close], along[close]
        gap = knot[b] - knot[a]
        size = np.sqrt(np.einsum("ij,ij->i", gap, gap))
        lack = np.maximum(thick * np.sin(np.minimum(reach / thick, math.pi / 2)) - size, 0)
        touching = np.bincount(a, lack > 0, nodes) + np.bincount(b, lack > 0, nodes)
        gap *= (0.6 * lack / size)[:, None]
        shove = np.stack([np.bincount(b, g, nodes) - np.bincount(a, g, nodes) for g in gap.T], axis=-1)
        knot += shove / np.sqrt(np.maximum(touching, 1))[:, None]
        knot -= knot.mean(axis=0)
        if lack.max() < 0.012 * thick:
            thick *= 1.0006 if thick > 8 else 1.002
    # Quedarse con los armónicos bajos borra el temblor de los nodos.
    wave = np.fft.rfft(knot, axis=0)[:36]
    smooth = np.fft.irfft(np.vstack([wave, np.zeros((9965, 3))]), 20000, axis=0) * 20000 / nodes
    check = smooth[::40]
    apart = np.linalg.norm(check[:, None] - check[None], axis=-1)
    order = np.abs(np.subtract.outer(np.arange(500), np.arange(500)))
    far = np.minimum(order, 500 - order) * nodes / 500 > 0.52 * math.pi * thick
    return smooth, apart[far].min() / 2


def _frames(tangents, closed=False):
    """Ejes perpendiculares a la curva transportados sin torsión.

    Con los ejes de Frenet el tubo se retorcería en cada inflexión. Si la curva se
    cierra, el giro que sobra se reparte por todo el recorrido.
    """
    axis = np.eye(3)[np.argmin(np.abs(tangents[0]))]
    side = np.empty_like(tangents)
    for i, t in enumerate(tangents):
        axis = axis - t * axis.dot(t)
        axis /= math.sqrt(axis.dot(axis))
        side[i] = axis
    up = np.cross(tangents, side)
    if closed:
        last = axis - tangents[0] * axis.dot(tangents[0])
        excess = math.atan2(last.dot(up[0]), last.dot(side[0]))
        turn = (-excess * np.arange(len(tangents)) / len(tangents))[:, None]
        side, up = np.cos(turn) * side + np.sin(turn) * up, np.cos(turn) * up - np.sin(turn) * side
    return side, up


def _round_corners(corners, radius, segments=4):
    """Polígono con las esquinas redondeadas en arco: puntos y normales hacia fuera."""
    corners = np.asarray(corners, float)
    points, normals = [], []
    for i, corner in enumerate(corners):
        back = _unit(corners[i - 1] - corner)
        ahead = _unit(corners[(i + 1) % len(corners)] - corner)
        half = math.acos(np.clip(back.dot(ahead), -1, 1)) / 2
        center = corner + _unit(back + ahead) * radius / math.sin(half)
        first = _unit(corner + back * radius / math.tan(half) - center)
        last = _unit(corner + ahead * radius / math.tan(half) - center)
        sweep = math.pi - 2 * half
        t = np.linspace(0, 1, segments + 1)[:, None]
        normal = (np.sin((1 - t) * sweep) * first + np.sin(t * sweep) * last) / math.sin(sweep)
        points.append(center + radius * normal)
        normals.append(normal)
    return np.vstack(points), np.vstack(normals)


# ---------------------------------------------------------------------------
# De curvas a superficies
# ---------------------------------------------------------------------------


def _skin(rings, closed=False, shift=0, poles=(False, False), normals=None):
    """Une anillos seguidos con cuadriláteros.

    ``poles`` remata el primer o el último anillo en un único vértice; ``shift``
    desfasa el cierre, que es lo que necesita una cinta de Möbius.
    """
    rows, cols = rings.shape[:2]
    index = np.arange(rows * cols).reshape(rows, cols)
    following = np.vstack([index[1:], np.roll(index[:1], -shift, axis=1)]) if closed else index[1:]
    current = index if closed else index[:-1]
    quads = np.stack(
        [current, np.roll(current, -1, axis=1), np.roll(following, -1, axis=1), following], axis=-1
    )
    points = rings.reshape(-1, 3)
    normals = None if normals is None else normals.reshape(-1, 3)
    keep = np.ones(len(points), bool)
    triangles = []
    if poles[0]:
        triangles.append(np.stack([np.zeros(cols, int), quads[0, :, 2], quads[0, :, 3]], axis=-1))
        quads = quads[1:]
        keep[1:cols] = False
    if poles[1]:
        tip = index[-1, 0]
        triangles.append(np.stack([quads[-1, :, 0], quads[-1, :, 1], np.full(cols, tip)], axis=-1))
        quads = quads[:-1]
        keep[tip + 1 :] = False
    renumber = np.cumsum(keep) - 1
    faces = [renumber[quads.reshape(-1, 4)]] + [renumber[t] for t in triangles]
    return Surface(points[keep], faces, None if normals is None else normals[keep])


def _shell(rings, closed=False, poles=(False, False)):
    """Como ``_skin``, con las normales sacadas de la propia rejilla.

    En las diferencias un tramo largo pesa más que uno corto: una cara plana sigue plana
    hasta donde empieza su canto. Con la media de Blender se abombaría.
    """
    around = np.roll(rings, -1, axis=1) - np.roll(rings, 1, axis=1)
    if closed:
        along = np.roll(rings, -1, axis=0) - np.roll(rings, 1, axis=0)
    else:
        along = np.gradient(rings, axis=0)
    normals = np.cross(around, along)
    normals /= np.maximum(np.linalg.norm(normals, axis=-1, keepdims=True), 1e-12)
    for end, beside in ((0, 1), (-1, -2)):
        if poles[end]:
            normals[end] = _unit(normals[beside].mean(axis=0))
    surface = _skin(rings, closed, poles=poles, normals=normals)
    return surface if _volume(surface) > 0 else surface._replace(normals=-surface.normals)


def _cap(rings):
    """Remate de un tubo de radio 1: distancia a la punta y radio de cada anillo.

    Con una semiesfera el reflejo se quiebra justo donde empieza. Aquí la curvatura entra
    poco a poco, a cambio de una punta algo más larga.
    """
    path = _drive([(0.55, 0), (1.25, 90)], soften=1.1)[:, ::2]
    path = path[np.linspace(0, len(path) - 1, rings + 1).astype(int)] / path[-1, 1]
    return path[-1, 0] - path[:0:-1, 0], 1 - path[:0:-1, 1]


def _stations(length, radius, closed, sides, spacing):
    """Dónde va cada anillo de un tubo y con qué radio.

    Se separan en proporción al grosor, así las caras salen casi cuadradas también donde
    el tubo adelgaza.
    """
    width = radius if callable(radius) else lambda u: np.full(np.shape(u), float(radius))
    rise, shape = _cap(sides // 3)
    start, end = (0.0, 0.0) if closed else (float(width(np.array(u))) for u in (0.0, 1.0))
    reach = rise[-1] + 0.5 * TAU / sides
    fine = np.linspace(start * reach, length - end * reach, 6000)
    pace = 1 / width(fine / length)
    paid = np.concatenate([[0], np.cumsum((pace[1:] + pace[:-1]) / 2 * np.diff(fine))])
    count = max(12, int(paid[-1] * sides / (spacing * TAU)))
    distance = np.interp(np.linspace(0, paid[-1], count, endpoint=not closed), paid, fine)
    if closed:
        return distance, width(distance / length)
    distance = np.concatenate([start * rise, distance, length - end * rise[::-1]])
    return distance, width(distance / length) * np.concatenate([shape, np.ones(count), shape[::-1]])


def _tube(path, radius=None, closed=False, sides=72, spacing=1.2, stations=None):
    """Tubo de sección circular a lo largo de una curva, con los extremos redondeados.

    ``radius`` es un número o una función del recorrido (0 a 1). ``stations`` impone los
    anillos (distancia y radio de cada uno) en las formas que nacen y mueren en punta.
    """
    length, at = _along(path, closed)
    distance, size = stations or _stations(length, radius, closed, sides, spacing)
    center, tangent = at(distance)
    side, up = _frames(tangent, closed)
    phi = np.arange(sides) * TAU / sides
    ring = np.cos(phi)[None, :, None] * side[:, None] + np.sin(phi)[None, :, None] * up[:, None]
    rings = center[:, None] + np.asarray(size)[:, None, None] * ring
    return _skin(rings, closed, poles=(not closed, not closed))


def _revolve(profile, sides=256, closed=False, normals=None):
    """Gira un perfil (radio, altura) alrededor de Z; el radio 0 se cierra en un polo.

    ``sides`` es el número de meridianos o directamente sus ángulos.
    """
    theta = np.arange(sides) * TAU / sides if np.isscalar(sides) else sides
    spin = np.stack([np.cos(theta), np.sin(theta)], axis=-1)

    def turn(line):
        flat = line[:, None, :1] * spin[None]
        return np.concatenate([flat, np.broadcast_to(line[:, None, 1:], (*flat.shape[:2], 1))], axis=-1)

    poles = (False, False) if closed else (profile[0, 0] < 1e-9, profile[-1, 0] < 1e-9)
    return _skin(turn(profile), closed, poles=poles, normals=None if normals is None else turn(normals))


def _lathe(moves, soften, rows=210):
    """Gira un perfil dado por tramos, como en ``_drive``, desde el polo de abajo al de arriba.

    El eje pasa por donde acaba el perfil. Lo que sobre o falte al empezar se corta o se
    alarga en horizontal, así que una base plana no tiene que medir lo justo.
    """
    profile = _drive(moves, soften)[:, ::2]
    profile[:, 0] -= profile[-1, 0]
    middle = profile[profile[:, 0] > 0]
    middle = middle[np.linspace(0, len(middle) - 1, rows).astype(int)[1:-1]]
    return _revolve(np.vstack([(0, profile[0, 1]), middle, (0, profile[-1, 1])]))


def _turned(corners, rows=260, sides=256):
    """Pieza de torno a partir de su silueta: puntos (radio, altura) del polo de abajo al de arriba.

    La curva sigue al otro lado del eje, así que cruza los polos en horizontal y salen redondos.
    """
    line, mirror, samples = np.asarray(corners, float), (-1, 1), 4000
    whole = np.vstack([line[:0:-1] * mirror, line, line[-2::-1] * mirror])
    profile = _spline(whole, samples=3 * samples + 1)[samples : 2 * samples + 1]
    profile[[0, -1], 0] = 0
    return _revolve(profile[np.linspace(0, samples, rows).astype(int)], sides)


def _strip(path, wide, half, thick, rows=480, sides=40):
    """Cinta de canto redondo a lo largo de una curva, con las puntas en semicírculo.

    ``wide`` dice hacia dónde se ensancha en cada punto de ``path``.
    """
    length, at = _along(path)
    tip = half * (1 - np.cos(np.linspace(0, math.pi / 2, 40)))
    distance = np.concatenate([tip, np.linspace(half, length - half, rows)[1:-1], length - tip[::-1]])
    center, tangent = at(distance)
    place = distance / length * (len(path) - 1)
    across = _unit(np.stack([np.interp(place, np.arange(len(path)), c) for c in wide.T], axis=-1))
    # A la distancia ``left`` de la punta, el medio ancho y el medio grosor siguen cada uno su círculo.
    left = np.minimum(distance, length - distance)
    span, flat = (np.sqrt(np.maximum(size**2 - np.maximum(size - left, 0) ** 2, 0)) for size in (half, thick))
    angle = np.linspace(-math.pi / 2, math.pi / 2, sides // 2)
    x = (span - flat)[:, None] + flat[:, None] * np.cos(angle)
    y = flat[:, None] * np.sin(angle)
    x, y = np.hstack([x, -x[:, ::-1]]), np.hstack([y, y[:, ::-1]])
    rings = center[:, None] + x[..., None] * across[:, None] + y[..., None] * np.cross(tangent, across)[:, None]
    return _shell(rings, poles=(True, True))


def _turn(axis, degrees):
    """Matriz de giro alrededor de un eje, dado por su letra o como vector."""
    return np.array(Matrix.Rotation(math.radians(degrees), 3, axis if isinstance(axis, str) else Vector(axis)))


def _move(surface, turn=None, shift=(0.0, 0.0, 0.0), scale=1.0):
    """La misma malla con otro tamaño, girada y en otro sitio."""
    turn = np.eye(3) if turn is None else turn
    normals = None if surface.normals is None else surface.normals @ turn.T
    return surface._replace(points=scale * surface.points @ turn.T + shift, normals=normals)


def _join(*surfaces):
    """Reúne piezas sueltas en una sola malla."""
    offset = np.cumsum([0] + [len(s.points) for s in surfaces])
    faces = [f + o for s, o in zip(surfaces, offset) for f in s.faces]
    normals = None if any(s.normals is None for s in surfaces) else np.vstack([s.normals for s in surfaces])
    return Surface(np.vstack([s.points for s in surfaces]), faces, normals)


def _rounded_hull(points, radius, segments=4):
    """Poliedro convexo con todas las aristas redondeadas y las caras planas intactas.

    Es la envolvente de los puntos engordada con una bola: cada arista se vuelve un
    trozo de cilindro y cada vértice, uno de esfera. Así las normales son exactas y
    las caras grandes no se abomban al sombrear.
    """
    bm = bmesh.new()
    for p in points:
        bm.verts.new(p)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(0.2), verts=bm.verts, edges=bm.edges)
    bm.normal_update()

    directions, positions, faces = [], [], []

    def add(vert, direction):
        directions.append(direction)
        positions.append(np.array(vert.co) + radius * direction)
        return len(positions) - 1

    def between(first, second, t):
        """Dirección intermedia entre dos normales, a velocidad constante."""
        angle = math.acos(np.clip(first.dot(second), -1, 1))
        return (math.sin((1 - t) * angle) * first + math.sin(t * angle) * second) / math.sin(angle)

    facing = {f: np.array(f.normal) for f in bm.faces}
    corner = {(v, f): add(v, facing[f]) for f in bm.faces for v in f.verts}
    faces += [[corner[v, f] for v in f.verts] for f in bm.faces]

    arcs = {}
    for edge in bm.edges:
        loop = edge.link_loops[0]
        left, right = loop.face, loop.link_loop_radial_next.face
        for vert in edge.verts:
            steps = np.arange(1, segments) / segments
            middle = [add(vert, between(facing[left], facing[right], t)) for t in steps]
            arcs[vert, left, right] = [corner[vert, left], *middle, corner[vert, right]]
            arcs[vert, right, left] = arcs[vert, left, right][::-1]
        a, b = (arcs[v, left, right] for v in (loop.vert, loop.link_loop_next.vert))
        faces += [[a[i], a[i + 1], b[i + 1], b[i]] for i in range(segments)]

    for vert in bm.verts:
        rim, loop = [], vert.link_loops[0]
        for _ in vert.link_loops:
            following = loop.link_loop_prev.link_loop_radial_next
            rim += arcs[vert, loop.face, following.face][:-1]
            loop = following
        middle = _unit(np.sum([directions[i] for i in rim], axis=0))
        layers = max(2, segments - 1)
        for layer in range(1, layers):
            t = layer / layers
            inner = [add(vert, _unit((1 - t) * directions[i] + t * middle)) for i in rim]
            faces += [[rim[i - 1], rim[i], inner[i], inner[i - 1]] for i in range(len(rim))]
            rim = inner
        tip = add(vert, middle)
        faces += [[rim[i - 1], rim[i], tip] for i in range(len(rim))]
    bm.free()

    by_sides = {}
    for face in faces:
        by_sides.setdefault(len(face), []).append(face)
    return Surface(np.array(positions), [np.array(f) for f in by_sides.values()], np.array(directions))


# ---------------------------------------------------------------------------
# Superficies implícitas y almohadilladas
# ---------------------------------------------------------------------------


def _blend(distances, softness):
    """Unión suave de varias distancias: donde dos superficies se acercan, se funden."""
    distances = np.stack(distances)
    nearest = distances.min(axis=0)
    return nearest - softness * np.log(np.exp((nearest - distances) / softness).sum(axis=0))


def _blend_many(distances, softness):
    """Como ``_blend``, pero sin guardar todas las distancias a la vez: sirve para decenas."""
    distances = iter(distances)
    nearest = next(distances)
    weight = np.ones_like(nearest)
    for distance in distances:
        closer = np.minimum(nearest, distance)
        weight = weight * np.exp((closer - nearest) / softness) + np.exp((closer - distance) / softness)
        nearest = closer
    return nearest - softness * np.log(weight)


def _within(distances, softness):
    """Intersección suave: lo que queda dentro de todas, con las aristas redondeadas."""
    return -_blend([-d for d in distances], softness)


def _ball(p, center, radius):
    return np.linalg.norm(p - np.asarray(center, float), axis=-1) - radius


def _ellipsoid(p, center, radii, axes=np.eye(3)):
    """Distancia aproximada a un elipsoide de ejes dados (filas de ``axes``)."""
    local = (p - np.asarray(center, float)) @ np.asarray(axes, float).T
    scaled = np.linalg.norm(local / radii, axis=-1)
    slope = np.linalg.norm(local / np.square(radii), axis=-1)
    return scaled * (scaled - 1) / np.maximum(slope, 1e-9)


def _petals(p, count, offset, radii):
    """Distancias a una corona de elipsoides; ``radii`` va hacia fuera, en grosor y de lado."""
    petals = []
    for k in range(count):
        angle = TAU * (k / count + 0.25)
        out = np.array([math.cos(angle), 0, math.sin(angle)])
        across = np.array([-math.sin(angle), 0, math.cos(angle)])
        petals.append(_ellipsoid(p, out * offset, radii, (out, (0, 1, 0), across)))
    return petals


def _bar(p, axis, half, radius, ease=0.08):
    """Barra redonda centrada en el origen; ``ease`` ablanda el paso a la punta."""
    along = np.abs(p @ np.asarray(axis, float))
    beyond = ease * np.logaddexp(0, (along - half) / ease)
    across = np.maximum(np.einsum("...i,...i->...", p, p) - along**2, 0)
    return np.sqrt(across + beyond**2) - radius


def _implicit(field, reach, cells=128, rounds=14):
    """Malla de la superficie donde ``field`` vale cero (negativo dentro).

    La topología sale de «surface nets» en una rejilla. Después los vértices se
    reparten por la superficie y vuelven a ella con pasos de Newton, y las normales
    se leen del campo: así no queda rastro de la rejilla en los reflejos.
    """
    reach = np.broadcast_to(np.asarray(reach, float), 3)
    cell = 2 * reach.max() / cells
    axes = [(np.arange(-n, n) + 0.5) * cell for n in np.ceil(reach / cell + 1).astype(int)]
    inside = field(np.stack(np.meshgrid(*axes, indexing="ij"), axis=-1)) < 0

    filled = inside.astype(np.int8)
    for axis in range(3):
        filled = np.delete(filled, 0, axis) + np.delete(filled, -1, axis)
    active = (filled > 0) & (filled < 8)
    index = np.full(active.shape, -1)
    index[active] = np.arange(active.sum())
    points = np.stack([a[i] + cell / 2 for a, i in zip(axes, np.nonzero(active))], axis=-1)

    quads = []
    for axis in range(3):
        node, box = np.moveaxis(inside, axis, 0), np.moveaxis(index, axis, 0)
        k, i, j = np.nonzero(node[:-1, 1:-1, 1:-1] != node[1:, 1:-1, 1:-1])
        ring = np.stack([box[k, i, j], box[k, i + 1, j], box[k, i + 1, j + 1], box[k, i, j + 1]], axis=-1)
        # El sentido depende de qué lado está dentro y, en el eje Y, los otros dos van al revés.
        flip = node[k, i + 1, j + 1] == (axis == 1)
        ring[flip] = ring[flip][:, ::-1]
        quads.append(ring)
    quads = np.vstack(quads)

    start, end = quads.ravel(), np.roll(quads, -1, axis=1).ravel()
    degree = np.bincount(start)[:, None]
    nudge = np.eye(3) * cell * 0.02

    def gradient(p):
        return np.stack([field(p + e) - field(p - e) for e in nudge], axis=-1) / (cell * 0.04)

    def settle(p, slope):
        move = field(p)[:, None] * slope / np.maximum(np.einsum("ij,ij->i", slope, slope), 1e-9)[:, None]
        size = np.linalg.norm(move, axis=1, keepdims=True)
        return p - move * np.minimum(1, cell / np.maximum(size, 1e-12))

    slope = gradient(points)
    points = settle(points, slope)
    for _ in range(rounds):
        mean = np.stack([np.bincount(start, points[end, k]) for k in range(3)], axis=-1) / degree
        normal, pull = _unit(slope), mean - points
        points = points + 0.7 * (pull - normal * np.einsum("ij,ij->i", pull, normal)[:, None])
        slope = gradient(points)
        points = settle(points, slope)
    points = settle(points, gradient(points))
    return Surface(points, [quads], _unit(gradient(points)))


def _membrane(points, outline):
    """Cuadrado de la altura de una membrana cosida al contorno e hinchada, y su gradiente.

    Es la solución de Poisson: en una tira la altura da un semicírculo exacto, así que el
    grosor sigue al ancho de cada zona y no queda cresta de tejado en el centro. Se
    resuelve sumando logaritmos con focos por fuera del contorno; dentro no hay malla
    ni, por tanto, ruido que asome en los reflejos.
    """
    along = np.roll(outline, -1, axis=0) - np.roll(outline, 1, axis=0)
    outward = _unit(np.stack([along[:, 1], -along[:, 0]], axis=-1))
    focus = outline + 1.2 * np.linalg.norm(along, axis=1).mean() * outward

    def gaps(p):
        return p[:, None, 0] - focus[None, :, 0], p[:, None, 1] - focus[None, :, 1]

    x, z = gaps(outline)
    system = np.hstack([np.log(x * x + z * z), np.ones((len(outline), 1))])
    weight = np.linalg.lstsq(system, np.square(outline).sum(axis=1), rcond=1e-14)[0]
    level, slope = np.empty(len(points)), np.empty((len(points), 2))
    for part in np.array_split(np.arange(len(points)), len(points) // 3000 + 1):
        x, z = gaps(points[part])
        reach = x * x + z * z
        level[part] = np.log(reach) @ weight[:-1] + weight[-1]
        slope[part] = 2 * np.stack([(x / reach) @ weight[:-1], (z / reach) @ weight[:-1]], axis=-1)
    return (level - np.square(points).sum(axis=1)) / 2, slope / 2 - points


def _pillow(outline, swell, rows=64):
    """Cuerpo abombado por las dos caras a partir de un contorno plano (XZ).

    ``swell`` convierte la altura de la membrana en grosor. El contorno va en sentido
    antihorario y debe verse entero desde el origen.
    """
    # Los anillos se aprietan junto al canto, donde la pendiente es vertical.
    spread = 1 - np.linspace(1, 0, rows) ** 2
    flat = (spread[:, None, None] * outline).reshape(-1, 2)
    square, slope = _membrane(flat, outline)
    square[-len(outline) :] = 0
    height = np.sqrt(np.maximum(square, 0))
    rate = (swell(height + 1e-6) - swell(height - 1e-6)) / 2e-6
    front = np.stack([flat[:, 0], -swell(height), flat[:, 1]], axis=-1).reshape(rows, -1, 3)
    # Multiplicada por la altura, la normal sigue siendo finita en el canto, donde la pendiente no lo es.
    normal = np.stack([-rate * slope[:, 0] / 2, -height, -rate * slope[:, 1] / 2], axis=-1)
    normal = normal.reshape(rows, -1, 3)
    mirror = np.array([1, -1, 1])
    rings = np.vstack([front, front[-2::-1] * mirror])
    return _skin(rings, poles=(True, True), normals=_unit(np.vstack([normal, normal[-2::-1] * mirror])))


# ---------------------------------------------------------------------------
# Tela inflada
# ---------------------------------------------------------------------------


def _even(outline, spacing):
    """Reparte puntos a la misma distancia por un contorno cerrado."""
    loop = np.vstack([outline, outline[:1]])
    mark = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(loop, axis=0), axis=1))])
    count = round(mark[-1] / spacing)
    place = np.arange(count) * mark[-1] / count
    return np.stack([np.interp(place, mark, loop[:, k]) for k in range(2)], axis=-1)


def _soften(outline, width):
    """Redondea por igual todas las esquinas de un contorno cerrado (media móvil)."""
    dense = np.pad(_even(outline, width / 60), ((60, 60), (0, 0)), mode="wrap")
    window = np.hanning(121)
    window /= window.sum()
    return np.stack([np.convolve(c, window, mode="valid") for c in dense.T], axis=-1)


def _trace(field, reach, columns=900):
    """Contorno donde un campo plano vale cero, visto desde el origen en todas las direcciones."""
    angle = np.arange(columns) * TAU / columns
    ray = np.stack([np.cos(angle), np.sin(angle)], axis=-1)
    low = np.zeros(columns)
    for t in np.linspace(0, reach, 400):
        inside = field(t * ray) < 0
        low = np.where(inside, t, low)
    high = low + reach / 399
    for _ in range(30):
        middle = (low + high) / 2
        inside = field(middle[:, None] * ray) < 0
        low, high = np.where(inside, middle, low), np.where(inside, high, middle)
    return low[:, None] * ray


def _next(*counts):
    """Vecino siguiente y anterior de cada punto en una lista de contornos cerrados seguidos."""
    start = np.cumsum((0, *counts[:-1]))
    ahead = np.concatenate([(np.arange(n) + 1) % n + s for n, s in zip(counts, start)])
    return ahead, np.argsort(ahead)


def _triangulate(outline, spacing, hole=None):
    """Triángulos casi equiláteros dentro de un contorno; sus puntos van primero.

    Si hay agujero, su contorno (convexo) va detrás del de fuera. Una red hexagonal no tiene dirección preferente, así que las arrugas nacen donde
    toca y no a lo largo de las filas de una cuadrícula.
    """
    low, high = outline.min(axis=0), outline.max(axis=0)
    columns = np.arange(low[0], high[0] + spacing, spacing)
    x, z = np.meshgrid(columns, np.arange(low[1], high[1], spacing * math.sqrt(3) / 2))
    x[1::2] += spacing / 2
    grid = np.stack([x.ravel(), z.ravel()], axis=-1)
    outer = len(outline)
    if hole is not None:
        outline = np.vstack([outline, hole])
    ahead = _next(outer, len(outline) - outer)[0]
    # Un punto está dentro si una semirrecta que sale de él cruza el contorno un número impar de veces.
    run, rise = (outline[ahead] - outline).T
    x, z = grid[:, None, 0], grid[:, None, 1]
    crosses = (outline[:, 1] > z) != (outline[:, 1] + rise > z)
    with np.errstate(divide="ignore", invalid="ignore"):
        where = outline[:, 0] + (z - outline[:, 1]) * run / rise
    inside = (crosses & (x < where)).sum(axis=1) % 2 == 1
    clear = np.linalg.norm(grid[:, None] - outline[None], axis=-1).min(axis=1) > 0.62 * spacing
    points = np.vstack([outline, grid[inside & clear]])
    border = len(outline)

    def triangles():
        inner = [(k, int(ahead[k])) for k in range(outer, border)]
        found = np.array(delaunay_2d_cdt(points.tolist(), inner, [list(range(outer))], 1, 1e-9)[2])
        # Los que solo tocan el borde del agujero son los que lo tapan.
        return found[~((found >= outer) & (found < border)).all(axis=1)]

    for _ in range(4):
        # Cada punto se acerca a la media de sus vecinos: junto al borde la red se acomoda a él.
        corner = triangles()
        side = np.stack([corner, np.roll(corner, -1, axis=1)], axis=-1).reshape(-1, 2)
        here, there = np.vstack([side, side[:, ::-1]]).T
        mean = np.stack([np.bincount(here, points[there, k]) for k in range(2)], axis=-1)
        mean /= np.bincount(here)[:, None]
        points[border:] += 0.6 * (mean - points)[border:]
    return points, triangles()


def _hinges(triangles):
    """Aristas únicas y, para cada una que une dos triángulos, los dos vértices opuestos."""
    edge = np.stack([triangles, np.roll(triangles, -1, axis=1)], axis=-1).reshape(-1, 2)
    edge = np.sort(edge, axis=1)
    order = np.lexsort((edge[:, 1], edge[:, 0]))
    edge, opposite = edge[order], np.roll(triangles, -2, axis=1).ravel()[order]
    first = np.nonzero(np.r_[True, (edge[1:] != edge[:-1]).any(axis=1)])[0]
    pair = first[np.diff(np.r_[first, len(edge)]) == 2]
    return edge[first], np.stack([opposite[pair], opposite[pair + 1]], axis=-1)


def _independent(pairs):
    """Separa las parejas en tandas que no comparten vértice, para resolverlas a la vez."""
    busy, batches = {}, []
    for index, (a, b) in enumerate(pairs.tolist()):
        taken = busy.get(a, 0) | busy.get(b, 0)
        color = 0
        while taken >> color & 1:
            color += 1
        if color == len(batches):
            batches.append([])
        batches[color].append(index)
        busy[a] = busy.get(a, 0) | 1 << color
        busy[b] = busy.get(b, 0) | 1 << color
    return [np.array(b) for b in batches]


def _inflate(points, skin, links, bends, hold, push=0.012, steps=700, damping=0.985):
    """Hincha una tela con presión hasta que se asienta (dinámica basada en posiciones).

    ``links`` y ``bends`` son (parejas, longitud en reposo, rigidez de 0 a 1) y ``hold``
    corrige los puntos al final de cada paso para que ninguna zona atraviese a otra. Todo
    va en serie y con doble precisión, así que dos ejecuciones dan la misma malla.
    """
    groups = []
    for pairs, rest, stiffness in (*links, *bends):
        for batch in _independent(pairs):
            groups.append((pairs[batch, 0], pairs[batch, 1], rest[batch], stiffness / 2))
    drift = np.zeros_like(points)
    a, b, c = skin.T
    count = len(points)
    for step in range(steps):
        ab, ac = points[b] - points[a], points[c] - points[a]
        normal = np.stack(
            [
                ab[:, 1] * ac[:, 2] - ab[:, 2] * ac[:, 1],
                ab[:, 2] * ac[:, 0] - ab[:, 0] * ac[:, 2],
                ab[:, 0] * ac[:, 1] - ab[:, 1] * ac[:, 0],
            ]
        )
        force = np.stack([sum(np.bincount(v, n, count) for v in (a, b, c)) for n in normal], axis=-1)
        before = points.copy()
        points += drift + push * force
        for i, j, rest, half in groups:
            gap = points[j] - points[i]
            length = np.sqrt(np.einsum("ij,ij->i", gap, gap))
            gap *= (half * (length - rest) / length)[:, None]
            points[i] += gap
            points[j] -= gap
        hold(points)
        drift = (points - before) * damping
    return points


def _refine(points, triangles):
    """Subdivisión de Loop de una malla cerrada: la redondea sin dejar rastro de los triángulos."""
    count = len(points)
    side = np.sort(np.stack([triangles, np.roll(triangles, -1, axis=1)], axis=-1), axis=-1)
    edges, which = np.unique(side.reshape(-1, 2) @ (count, 1), return_inverse=True)
    a, b = np.divmod(edges, count)
    opposite = np.roll(triangles, -2, axis=1).ravel()

    def gather(index, values, size):
        return np.stack([np.bincount(index, v, size) for v in values.T], axis=-1)

    middle = 0.375 * (points[a] + points[b]) + 0.125 * gather(which, points[opposite], len(edges))
    ends, others = np.concatenate([a, b]), np.concatenate([b, a])
    degree = np.bincount(ends, minlength=count)[:, None]
    beta = (0.625 - (0.375 + 0.25 * np.cos(TAU / degree)) ** 2) / degree
    corners = (1 - degree * beta) * points + beta * gather(ends, points[others], count)
    t0, t1, t2 = triangles.T
    m0, m1, m2 = count + which.reshape(-1, 3).T
    pieces = ((t0, m0, m2), (m0, t1, m1), (m2, m1, t2), (m0, m1, m2))
    return np.vstack([corners, middle]), np.vstack([np.stack(p, axis=-1) for p in pieces])


def _balloon(outline, hole=None, spacing=0.024, weld=0.045, slack=1.07, gather=1.0, bend=0.5, wave=0.03, seed=1):
    """Dos láminas soldadas por el borde e infladas, con la pestaña de la soldadura.

    ``hole`` es el contorno de un agujero, en sentido horario: también se suelda.

    Al hincharse, el contorno tiene que encoger y la tela sobrante se frunce junto a la
    costura: las arrugas salen de la física. ``slack`` da tela de más a las dos caras,
    ``gather`` encoge la costura, ``bend`` es la rigidez al doblarse y ``wave``, cuánto
    puede ondular la pestaña.
    """
    loops = [_even(line, spacing) for line in (outline, hole) if line is not None]
    flat, triangles = _triangulate(loops[0], spacing, *loops[1:])
    seam = np.vstack(loops)
    ring, inner = len(seam), len(flat) - len(seam)
    ahead, behind = _next(*map(len, loops))
    along = seam[ahead] - seam[behind]
    rim = seam + weld * _unit(np.stack([along[:, 1], -along[:, 0]], axis=-1))

    # Orden de vértices: costura, cara delantera, cara trasera y borde de la pestaña.
    back = np.where(triangles < ring, triangles, triangles + inner)
    here = np.arange(ring)
    outer = ring + 2 * inner
    strips = (here, here + outer, ahead + outer), (here, ahead + outer, ahead)
    flange = np.vstack([np.stack(s, axis=-1) for s in strips])
    plane = np.vstack([flat, flat[ring:], rim])
    noise = np.random.default_rng(seed).normal(0, 0.05 * spacing, len(plane))
    points = np.stack([plane[:, 0], noise, plane[:, 1]], axis=-1)
    points[ring : ring + inner, 1] -= 0.1 * spacing
    points[ring + inner : outer, 1] += 0.1 * spacing

    # Visto desde -Y, un contorno antihorario en XZ ya mira hacia la cámara.
    skin = np.vstack([triangles, back[:, ::-1]])

    def rest(pairs):
        return np.linalg.norm(plane[pairs[:, 0]] - plane[pairs[:, 1]], axis=1)

    links, bends = [], []
    for part, extra, fold in ((triangles, slack, bend), (back, slack, bend), (flange, 1.0, 0.5)):
        edges, wings = _hinges(part)
        loose = (edges >= ring).any(axis=1)
        links.append((edges, rest(edges) * np.where(loose, extra, gather), 1.0))
        bends.append((wings, rest(wings) * extra, fold))
    stiff = np.r_[here, np.arange(outer, outer + ring)]

    def hold(p):
        # La soldadura es doble y rígida: ondula un poco, pero no llega a doblarse sobre la tela.
        p[stiff, 1] = wave * np.tanh(p[stiff, 1] / wave)

    points = _inflate(points, skin, links, bends, hold)
    return _seal(points, triangles, back, ahead, behind)


def _seal(points, front, back, ahead, behind, thickness=0.014):
    """Cierra el globo: da grosor a la pestaña, le redondea el canto y suaviza el conjunto.

    ``ahead`` y ``behind`` son los vecinos de cada punto de la costura. La costura se desdobla en una copia para la cara de delante y otra para la de detrás.
    Entre las dos, la pestaña es una tira de anillos que da la vuelta por el canto.
    """
    ring = len(ahead)
    seam, rim = points[:ring], points[-ring:]
    out = _unit(rim - seam)
    normal = _unit(np.cross(out, seam[ahead] - seam[behind]))
    # El canto crece hacia dentro: por fuera, los puntos chocarían en los rincones del contorno.
    angle = np.linspace(0, math.pi, 5)[:, None, None]
    edge = rim + thickness / 2 * (np.cos(angle) * normal + (np.sin(angle) - 1) * out)
    lift = thickness / 2 * normal
    points = np.vstack([seam + lift, *edge, seam - lift, points[ring:-ring]])

    band = np.arange((len(edge) + 2) * ring).reshape(-1, ring)
    here, there = band[:-1].ravel(), band[1:].ravel()
    here_next, there_next = (b[:, ahead].ravel() for b in (band[:-1], band[1:]))
    strips = [np.stack(t, axis=-1) for t in ((here, there, there_next), (here, there_next, here_next))]
    # Las caras conservan su numeración, corrida lo que ocupan los anillos nuevos.
    shift = band[-1, 0]
    front, back = np.where(front < ring, front, front + shift), back + shift
    points, faces = _refine(points, np.vstack([front, *strips, back[:, ::-1]]))
    return Surface(points, [faces])


# ---------------------------------------------------------------------------
# Acabado
# ---------------------------------------------------------------------------


def _enclosing_ball(points):
    """Centro y radio de la menor esfera que encierra los puntos.

    Crece desde dos puntos lejanos y añade siempre el que más sobresale, así que solo
    resuelve esferas de cuatro o cinco puntos.
    """

    def smallest(candidates, slack=1e-9):
        best = None
        for size in (2, 3, 4):
            for subset in itertools.combinations(candidates, size):
                base = points[subset[0]]
                spread = points[list(subset[1:])] - base
                gram = spread @ spread.T
                if abs(np.linalg.det(gram)) < 1e-14:
                    continue
                center = base + np.linalg.solve(gram, np.diag(gram) / 2) @ spread
                radius = np.linalg.norm(points[subset[0]] - center)
                reach = np.linalg.norm(points[candidates] - center, axis=1).max()
                if reach <= radius * (1 + slack) and (best is None or radius < best[1]):
                    best = center, radius, list(subset)
        # Con puntos casi pegados el redondeo puede dejar fuera a todas: se admite un poco más de error.
        return best or smallest(candidates, 100 * slack)

    first = int(np.argmax(np.linalg.norm(points - points.mean(axis=0), axis=1)))
    support = [first, int(np.argmax(np.linalg.norm(points - points[first], axis=1)))]
    for _ in range(60):
        center, radius, support = smallest(support)
        distance = np.linalg.norm(points - center, axis=1)
        farthest = int(np.argmax(distance))
        if distance[farthest] <= radius * (1 + 1e-7) or farthest in support:
            break
        support.append(farthest)
    return center, float(distance.max())


def _volume(surface):
    """Volumen con signo: negativo si las caras miran hacia dentro."""
    total = 0.0
    for face in surface.faces:
        corner = surface.points[face]
        for k in range(1, face.shape[1] - 1):
            total += np.einsum("ij,ij->", corner[:, 0], np.cross(corner[:, k], corner[:, k + 1]))
    return total / 6


def _to_mesh(name, surface):
    """Vuelca la superficie en una malla de Blender con sombreado suave."""
    mesh = bpy.data.meshes.new(name)
    loops = np.concatenate([f.ravel() for f in surface.faces]).astype(np.int32)
    sizes = np.concatenate([np.full(len(f), f.shape[1]) for f in surface.faces])
    mesh.vertices.add(len(surface.points))
    mesh.loops.add(len(loops))
    mesh.polygons.add(len(sizes))
    mesh.vertices.foreach_set("co", surface.points.astype(np.float32).ravel())
    mesh.loops.foreach_set("vertex_index", loops)
    mesh.polygons.foreach_set("loop_start", (np.cumsum(sizes) - sizes).astype(np.int32))
    mesh.update(calc_edges=True)
    if mesh.validate():
        raise ValueError(f"{name}: Blender ha tenido que corregir la malla")
    mesh.shade_smooth()
    if surface.normals is not None:
        mesh.normals_split_custom_set_from_vertices(_unit(surface.normals).astype(np.float32))
    return mesh


# ---------------------------------------------------------------------------
# cristal: vidrio de aristas marcadas
# ---------------------------------------------------------------------------


def _cube():
    return _rounded_hull(np.array(list(itertools.product((-1, 1), repeat=3))) * 0.94, 0.06)


def _spring():
    turns, coil, pitch = 3.5, 0.62, 0.5

    def path(t):
        spin = TAU * turns * t
        return coil * np.cos(spin), coil * np.sin(spin), pitch * turns * (t - 0.5)

    return _tube(_curve(path), 0.165, sides=80)


def _prism():
    angle = np.arange(6) * TAU / 6
    hexagon = np.stack([np.cos(angle), np.sin(angle)], axis=-1) * 0.52
    return _rounded_hull([(x, y, z) for x, y in hexagon for z in (-1.05, 1.05)], 0.05)


def _pipe():
    inner, outer, half = 0.42, 0.74, 0.72
    wall = [(inner, -half), (outer, -half), (outer, half), (inner, half)]
    profile, normals = _round_corners(wall, 0.085, segments=8)
    return _revolve(profile, closed=True, normals=normals)


def _ring():
    path = _curve(lambda t: (0.68 * np.cos(TAU * t), 0.68 * np.sin(TAU * t), 0 * t), closed=True)
    return _tube(path, 0.32, closed=True, sides=128)


def _gem():
    tips = np.vstack([np.diag((0.6, 0.6, 1)), -np.diag((0.6, 0.6, 1))])
    return _rounded_hull(tips, 0.045)


def _diamond():
    """Talla brillante: mesa, corona, filetín y pabellón."""

    def crown(count, reach, level, shift=0.0):
        angle = (np.arange(count) + shift) * TAU / count
        return np.stack([reach * np.cos(angle), reach * np.sin(angle), np.full(count, level)], axis=-1)

    table, top, girdle, culet, upper, lower = 0.55, 0.36, 0.03, -0.88, 0.8, 0.3
    # Una faceta en cometa solo sale plana si sus vértices de en medio caen en el plano de los otros dos.
    lean = math.cos(TAU / 16)
    star = top + (upper * lean - table) * (girdle - top) / (1 - table)
    main = culet + lower * lean * (-girdle - culet)
    corners = [
        crown(8, table, top),
        crown(8, upper, star, 0.5),
        crown(16, 1, girdle),
        crown(16, 1, -girdle),
        crown(8, lower, main, 0.5),
        [(0, 0, culet)],
    ]
    return _rounded_hull(np.vstack(corners), 0.02, segments=3)


def _column():
    half, tall, bevel, twist = 0.46, 1.0, 0.05, math.radians(150)
    square = [(-half, -half), (half, -half), (half, half), (-half, half)]
    section, outward = _round_corners(square, 0.09, segments=8)
    # Bisel, fuste y bisel; un anillo en el centro de cada base la cierra plana.
    arc = np.linspace(0, math.pi / 2, 9)
    inset, rise = bevel * (1 - np.sin(arc)), bevel * (1 - np.cos(arc)) - tall
    shaft = np.linspace(bevel - tall, tall - bevel, 200)[1:-1]
    level = np.concatenate([[-tall], rise, shaft, -rise[::-1], [tall]])
    inset = np.concatenate([inset, np.zeros(len(shaft)), inset[::-1]])
    flat = section - inset[:, None, None] * outward
    flat = np.concatenate([np.zeros((1, *section.shape)), flat, np.zeros((1, *section.shape))])
    turn = (twist * level / (2 * tall))[:, None]
    x = np.cos(turn) * flat[..., 0] - np.sin(turn) * flat[..., 1]
    y = np.sin(turn) * flat[..., 0] + np.cos(turn) * flat[..., 1]
    return _shell(np.stack([x, y, np.broadcast_to(level[:, None], x.shape)], axis=-1), poles=(True, True))


def _bowl():
    outer, inner = 1.0, 0.76
    down, lip = np.linspace(-math.pi / 2, 0, 160), np.linspace(0, math.pi, 32)[1:-1]
    sphere = np.stack([np.cos(down), np.sin(down)], axis=-1)
    edge = np.stack([np.cos(lip), np.sin(lip)], axis=-1) * (outer - inner) / 2 + ((outer + inner) / 2, 0)
    profile = np.vstack([outer * sphere, edge, inner * sphere[::-1]])
    profile[[0, -1], 0] = 0
    return _revolve(profile)


def _bubbles():
    # Cada pompa se apoya en otra sin llegar a tocarla: dos vidrios que se cruzan se verían rotos.
    bubbles = [(np.zeros(3), 0.5)]
    resting = [(0, (1, -0.15, 0.3), 0.36), (0, (0.1, 0.15, 1), 0.27), (0, (0.5, -0.75, -0.65), 0.22), (1, (0.25, -0.4, 1), 0.17)]
    for support, toward, radius in resting:
        center, size = bubbles[support]
        bubbles.append((center + (size + radius + 0.012) * _unit(np.array(toward)), radius))
    ball = _quad_sphere(56)
    return _join(*[_move(ball, shift=center, scale=radius) for center, radius in bubbles])


def _pyramid():
    base = [(x, y, -0.5) for x in (-0.85, 0.85) for y in (-0.85, 0.85)]
    return _rounded_hull([*base, (0, 0, 0.85)], 0.07)


def _dodecahedron():
    golden = (1 + math.sqrt(5)) / 2
    corners = list(itertools.product((-1, 1), repeat=3))
    for a, b in itertools.product((-1 / golden, 1 / golden), (-golden, golden)):
        corners += [(0, a, b), (a, b, 0), (b, 0, a)]
    return _rounded_hull(np.array(corners) / math.sqrt(3), 0.06)


# ---------------------------------------------------------------------------
# nacar: vidrio liso y nacarado
# ---------------------------------------------------------------------------


def _geode():
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.9)
    points = [tuple(v.co) for v in bm.verts]
    bm.free()
    return _rounded_hull(points, 0.1)


def _hook():
    radius, thick = 0.64, 0.25
    path = _drive([(thick, 0), (radius * math.radians(230), 230), (thick, 0)], soften=0.3)
    return _tube(path, thick, sides=112)


def _drop():
    theta = np.linspace(0, math.pi, 220)
    height = -np.cos(theta)
    rise = np.maximum(height, 0)
    # Deformar un círculo con funciones suaves conserva la punta redonda sin costura alguna.
    radius = np.sin(theta) * (1 - 0.56 * rise**2.2)
    height = height + 1.05 * rise**3
    drop = _revolve(np.stack([radius, height], axis=-1))
    lean = np.maximum(drop.points[:, 2], 0) / height[-1]
    drop.points[:, 0] += 0.42 * lean**3
    return drop


def _capsule():
    # La curvatura suavizada disimula dónde acaba el cilindro y empieza la semiesfera.
    return _lathe([(0.86, 90), (0.72, 0), (0.86, 90)], soften=0.66)


def _trefoil():
    def path(t):
        reach, around = 1 + 0.5 * np.cos(3 * TAU * t), 2 * TAU * t
        return reach * np.cos(around), reach * np.sin(around), 0.52 * np.sin(3 * TAU * t)

    return _tube(_curve(path, closed=True), 0.35, closed=True, sides=96)


def _lens():
    theta = np.linspace(-math.pi / 2, math.pi / 2, 240)
    height = np.sign(theta) * np.abs(np.sin(theta)) ** (2 / 2.4)
    radius = np.sqrt(np.clip(1 - np.abs(height) ** 2.4, 0, None))
    radius[[0, -1]] = 0
    return _revolve(np.stack([radius, 0.42 * height], axis=-1))


def _infinity():
    # En el cruce, un tramo pasa por delante y el otro por detrás, a un pelo de tocarse.
    def path(t):
        turn = TAU * t
        return 1.2 * np.cos(turn), 0.26 * np.sin(turn), 0.62 * np.sin(2 * turn)

    return _tube(_curve(path, closed=True), 0.25, closed=True, sides=104)


def _clover():
    def field(p):
        return _blend(_petals(p, 4, 0.5, (0.47, 0.36, 0.45)), 0.07)

    return _implicit(field, (1.05, 0.45, 1.05), cells=150)


def _planet():
    ball = _quad_sphere(84)
    ball = ball._replace(points=0.6 * ball.points, normals=ball.points)
    inner, outer, half = 0.8, 1.14, 0.04
    wall = [(inner, -half), (outer, -half), (outer, half), (inner, half)]
    profile, normals = _round_corners(wall, 0.96 * half, segments=8)
    return _join(ball, _revolve(profile, closed=True, normals=normals))


def _ripple():
    # Las ondas acaban en cresta: ahí la cara va horizontal y enlaza sin quiebro con el canto redondo.
    edge, waves = 0.92, 3
    reach = np.linspace(0, edge, 280)
    level = 0.135 + 0.055 * np.cos(TAU * waves * reach / edge)
    rim = np.linspace(-math.pi / 2, math.pi / 2, 40)[1:-1]
    side = np.stack([edge + level[-1] * np.cos(rim), level[-1] * np.sin(rim)], axis=-1)
    under, over = np.stack([reach, -level], axis=-1), np.stack([reach, level], axis=-1)
    return _revolve(np.vstack([under, side, over[::-1]]))


def _hourglass():
    lean = 38  # grados entre la pared y el eje
    round_ = 0.2 * math.radians(90 + lean), 90 + lean
    return _lathe([(0.5, 0), round_, (0.6, 0), (0.24 * math.radians(2 * lean), -2 * lean), (0.6, 0), round_, (0.5, 0)], soften=0.3)


# ---------------------------------------------------------------------------
# plastilina: arcilla mate, blanda y amable
# ---------------------------------------------------------------------------


def _knot():
    # Cabeza de turco sobre una esfera: cuatro vueltas y tres ondas, pasando ora por encima ora por debajo.
    def path(t):
        around, tilt = 4 * TAU * t, 1.1 * np.cos(3 * TAU * t)
        reach = 1 + 0.28 * np.sin(9 * TAU * t)
        flat = reach * np.cos(tilt)
        return flat * np.cos(around), flat * np.sin(around), reach * np.sin(tilt)

    curve, radius = _tighten(_curve(path, closed=True))
    return _tube(curve, 0.985 * radius, closed=True, sides=76)


def _twist():
    strands, turns, core, offset = 3, 3, 0.62, 0.28

    def path(t):
        phase = TAU * turns * t
        reach = core + offset * np.cos(phase)
        return reach * np.cos(TAU * t), reach * np.sin(TAU * t), offset * np.sin(phase)

    def plump(t):
        # Más gordo por fuera que por dentro: con grosor constante se abrirían huecos en el borde.
        phase = TAU * turns * t
        return 1 + 0.3 * np.cos(phase) - 0.04 * np.cos(2 * phase)

    def rotated(points, k):
        c, s = math.cos(TAU * k / (strands * turns)), math.sin(TAU * k / (strands * turns))
        return points @ np.array([(c, s, 0), (-s, c, 0), (0, 0, 1)])

    # Los tres cordones son el mismo, girado. Engorda hasta rozar al vecino.
    curve = _curve(path, closed=True)
    t = np.arange(800) / 800
    apart = np.linalg.norm(curve[::25][:, None] - rotated(curve[::25], 1)[None], axis=-1)
    snug = 0.985 * (apart / (plump(t)[:, None] + plump(t)[None])).min()

    # El grosor va con el ángulo y el tubo pide distancia recorrida: se tabula el cambio.
    step = np.linalg.norm(np.diff(curve, axis=0, append=curve[:1]), axis=1)
    travelled = np.concatenate([[0], np.cumsum(step)]) / step.sum()
    angle = np.linspace(0, 1, len(travelled))

    def width(u):
        return snug * plump(np.interp(u, travelled, angle))

    cord = _tube(curve, width, closed=True, sides=84, spacing=1.4)
    return _join(*[cord._replace(points=rotated(cord.points, k)) for k in range(strands)])


def _daisy():
    def field(p):
        petals = _petals(p, 5, 0.56, (0.42, 0.3, 0.385))
        return _blend([_blend(petals, 0.03), _ellipsoid(p, (0, 0, 0), (0.3, 0.42, 0.3))], 0.03)

    return _implicit(field, (1.05, 0.46, 1.05), cells=170, rounds=10)


def _plus():
    def field(p):
        return _blend([_bar(p, axis, 0.62, 0.34) for axis in ((1, 0, 0), (0, 0, 1))], 0.07)

    return _implicit(field, (1.05, 0.45, 1.05))


def _snail():
    # Espiral logarítmica sobre un cono: cada vuelta encoge en la misma proporción y se apoya
    # en la anterior, como en una concha, así que la punta se afina sola sin ningún remate.
    turns, shrink, lean = 10, 0.72, math.radians(18)
    fat = 0.965 * (1 - shrink) / (1 + shrink)

    def path(t):
        slant, spin = shrink ** (turns * t), TAU * turns * t
        reach = slant * math.sin(lean)
        return reach * np.cos(spin), reach * np.sin(spin), -slant * math.cos(lean)

    # El grosor de una espiral logarítmica baja en línea recta con la distancia recorrida.
    return _tube(_curve(path), lambda u: fat * (1 - u * (1 - shrink**turns)), sides=66)


def _quad_sphere(cells):
    """Esfera hecha con las seis caras de un cubo: sin polos que pellizquen el reflejo."""
    line = np.tan(np.linspace(-1, 1, cells + 1) * math.pi / 4)
    u, v = (a.ravel() for a in np.meshgrid(line, line, indexing="ij"))
    sides = []
    for axis, sign in itertools.product(range(3), (1, -1)):
        side = np.empty((len(u), 3))
        side[:, axis], side[:, (axis + 1) % 3], side[:, (axis + 2) % 3] = sign, sign * u, v
        sides.append(side)
    points = _unit(np.vstack(sides))
    corner = np.arange((cells + 1) ** 2).reshape(cells + 1, cells + 1)
    quad = np.stack([corner[:-1, :-1], corner[1:, :-1], corner[1:, 1:], corner[:-1, 1:]], axis=-1)
    quads = np.vstack([quad.reshape(-1, 4) + k * len(u) for k in range(6)])
    _, first, same = np.unique(points.round(9), axis=0, return_index=True, return_inverse=True)
    return Surface(points[first], [same.ravel()[quads]])


def _pebble():
    stone = _quad_sphere(88)
    x, y, z = stone.points.T
    # Ondas muy largas: irregular en la silueta, sin un solo bulto en el reflejo.
    swell = 1 + 0.13 * np.sin(1.9 * x + 0.7) * np.cos(1.5 * z - 0.5)
    swell += 0.09 * np.sin(2.4 * z + 1.2 * y + 0.9) + 0.08 * np.cos(2.6 * x - 1.4 * y + 0.4)
    swell -= 0.05 * np.sin(3.1 * y - 1.7 * x)
    return stone._replace(points=stone.points * swell[:, None] * (1.0, 0.84, 0.58))


def _cursor():
    arrow = np.array([(0, 1.02), (-0.86, -0.82), (0, -0.52), (0.86, -0.82)])
    return _pillow(_soften(arrow, 0.56)[::4], lambda h: 0.36 * np.tanh(h / 0.36))


def _dice():
    half, corner, pip, gap = 0.72, 0.2, 0.125, 0.35
    middle, rising, falling = [(0.0, 0.0)], [(-gap, -gap), (gap, gap)], [(-gap, gap), (gap, -gap)]
    # Cara (eje y sentido) y puntos; las opuestas suman siete.
    sides = {
        (1, -1): middle + rising + falling,
        (1, 1): rising,
        (0, 1): middle + rising,
        (0, -1): rising + falling,
        (2, 1): middle,
        (2, -1): rising + falling + [(-gap, 0.0), (gap, 0.0)],
    }
    holes = [np.insert(spot, axis, sign * (half + 0.045)) for (axis, sign), spots in sides.items() for spot in spots]

    def field(p):
        over = np.abs(p) - (half - corner)
        box = np.linalg.norm(np.maximum(over, 0), axis=-1) + np.minimum(over.max(axis=-1), 0) - corner
        dents = np.full(box.shape, np.inf)
        for hole in holes:
            np.minimum(dents, _ball(p, hole, pip), out=dents)
        return _within([box, -dents], 0.018)

    return _implicit(field, 0.78, cells=150)


def _meringue():
    theta = np.linspace(0, math.pi, 280)
    height = -np.cos(theta)
    rise = np.maximum(height, 0)
    radius = np.sin(theta) * (1 - 0.5 * rise**2)
    # La base se aplasta y la punta se estira; en medio las dos fórmulas empalman sin quiebro.
    level = 0.6 * height + 1.05 * rise**3
    around = np.arange(420) * TAU / 420
    phase = 7 * (around + 1.15 * level[:, None])
    # Surcos: el seno en valor absoluto, con el fondo un poco romo.
    groove = 1 - np.sqrt(np.sin(phase / 2) ** 2 + 0.012)
    reach = radius[:, None] * (1 - 0.2 * groove)
    x = reach * np.cos(around) + 0.12 * (np.maximum(level, 0) / level[-1])[:, None] ** 3
    rings = np.stack([x, reach * np.sin(around), np.broadcast_to(level[:, None], x.shape)], axis=-1)
    return _skin(rings, poles=(True, True))


def _mushroom():
    stem = [(0, -0.95), (0.25, -0.93), (0.37, -0.78), (0.33, -0.5), (0.25, -0.24), (0.29, -0.07)]
    cap = [(0.56, -0.09), (0.86, -0.15), (1.03, 0.0), (0.98, 0.31), (0.72, 0.63), (0.38, 0.82), (0, 0.89)]
    return _turned(stem + cap)


def _rainbow():
    leg, thick = 0.3, 0.165

    def arch(reach):
        path = _drive([(leg, 0), (reach * math.pi, 180), (leg, 0)], soften=0.24, heading=90)
        return _tube(path + (reach, 0, 0), thick, sides=76)

    return _join(*[arch(reach) for reach in (0.95, 0.6, 0.25)])


def _cairn():
    ball, level, stones = _quad_sphere(60).points, 0.0, []
    for wide, deep, tall, x, y in ((0.8, 0.7, 0.27, 0, 0), (0.6, 0.55, 0.23, 0.08, -0.03), (0.45, 0.4, 0.2, -0.05, 0.03), (0.3, 0.28, 0.17, 0.03, 0)):
        # Algo más planas que un elipsoide, como un canto de río.
        stone = np.stack([ball[:, 0], ball[:, 1], np.sign(ball[:, 2]) * np.abs(ball[:, 2]) ** 0.82], axis=-1)
        stones.append(stone * (wide, deep, tall) + (x, y, level + tall))
        level += 1.96 * tall
    faces = _quad_sphere(60).faces
    return _join(*[Surface(stone, faces) for stone in stones])


# ---------------------------------------------------------------------------
# holograma: satinado tornasolado
# ---------------------------------------------------------------------------


def _football():
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.95)
    points = [e.verts[i].co.lerp(e.verts[1 - i].co, 1 / 3) for e in bm.edges for i in (0, 1)]
    bm.free()
    return _rounded_hull(points, 0.07)


def _pleats():
    folds, slab, button = 16, 0.05, 0.19
    rim = np.linspace(-math.pi / 2, math.pi / 2, 15)
    # Anillos más juntos alrededor del botón, donde nacen los pliegues.
    spans = (0, 0.1, 9), (0.1, 0.3, 43), (0.3, 1 - slab, 59)
    flat = np.concatenate([np.linspace(*span, endpoint=False) for span in spans])
    radius = np.concatenate([flat, 1 - slab + slab * np.cos(rim), flat[::-1]])
    # Un botón central tapa el punto donde los pliegues se juntarían en una maraña.
    dome = slab + 0.16 * np.maximum(1 - (radius / button) ** 4, 0) ** 1.5
    level = np.concatenate([-dome[: len(flat)], slab * np.sin(rim), dome[-len(flat) :]])
    # Más meridianos en las crestas, que es donde la chapa dobla.
    step = np.arange(folds * 36) * TAU / 36
    angle = (step + 0.36 * np.sin(2 * step)) / folds
    disc = _revolve(np.stack([radius, level], axis=-1), sides=angle)
    reach = np.hypot(*disc.points.T[:2])
    ramp = np.clip((reach - button) / (1.5 * button), 0, 1)
    ramp = ramp * ramp * (3 - 2 * ramp)
    # Zigzag de crestas romas (el arcoseno de un seno recortado); junto al botón nace como onda.
    around = np.arctan2(disc.points[:, 1], disc.points[:, 0])
    sharp = 0.55 + 0.42 * ramp
    zigzag = np.arcsin(sharp * np.sin(folds * around)) / np.arcsin(sharp)
    disc.points[:, 2] += 0.175 * zigzag * reach * ramp
    return disc


def _spindle():
    # Discos de canto redondo apilados: pomo arriba, vientre ancho y punta de trompo abajo.
    discs = [  # altura, radio y medio grosor
        (0.94, 0.17, 0.13),
        (0.66, 0.44, 0.2),
        (0.28, 0.76, 0.28),
        (-0.17, 0.58, 0.24),
        (-0.52, 0.36, 0.21),
        (-0.84, 0.18, 0.22),
    ]

    def field(p):
        return _blend([_ellipsoid(p, (0, 0, z), (wide, wide, tall)) for z, wide, tall in discs], 0.042)

    return _implicit(field, (0.84, 0.84, 1.14), cells=150, rounds=10)


def _ribbon():
    half, thick, sides = 0.33, 0.055, 128
    corners = [(-half, -thick), (half, -thick), (half, thick), (-half, thick)]
    section, _ = _round_corners(corners, thick * 0.96, segments=10)
    ring = np.vstack([section, section[:1]])
    mark = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1))])
    # Medio perímetro exacto a cada lado: al dar media vuelta, la sección encaja consigo misma.
    place = np.arange(sides) * mark[-1] / sides
    section = np.stack([np.interp(place, mark, ring[:, k]) for k in range(2)], axis=-1)

    def rings(u):
        out = np.stack([np.cos(u), np.sin(u), 0 * u], axis=-1)[:, None]
        up = np.array([0, 0, 1.0])
        c, s = np.cos(u / 2)[:, None, None], np.sin(u / 2)[:, None, None]
        wide, flat = c * out + s * up, c * up - s * out
        return 0.7 * out + section[None, :, :1] * wide + section[None, :, 1:] * flat

    return _skin(rings(np.arange(480) * TAU / 480), closed=True, shift=sides // 2)


def _cone():
    lean = 25  # grados entre la pared y el eje
    base, tip = 90 + lean, 90 - lean
    moves = [(0.6, 0), (0.22 * math.radians(base), base), (1.3, 0), (0.12 * math.radians(tip), tip)]
    return _lathe(moves, soften=0.26)


def _sparkle():
    tip = 172  # giro en cada punta: cuanto más cerca de 180, más se hunden los lados
    moves = [(0.045 * math.radians(tip), tip), (0.95, 90 - tip)] * 4
    outline = _drive(moves, soften=0.08, heading=90 - tip / 2, closed=True)[::28, ::2]
    return _pillow((outline - outline.mean(axis=0)) * (0.9, 1), lambda h: 1.15 * h)


def _corkscrew():
    turns, reach, pitch = 2.6, 0.56, 0.68
    spin = np.linspace(0, TAU * turns, 8000)
    c, s, still = np.cos(spin), np.sin(spin), np.zeros_like(spin)
    path = np.stack([reach * c, reach * s, pitch * (spin / TAU - turns / 2)], axis=-1)
    along = np.stack([-reach * s, reach * c, still + pitch / TAU], axis=-1)
    return _strip(path, _unit(np.cross(along, np.stack([c, s, still], axis=-1))), half=0.21, thick=0.032)


def _petal(length, width, base, lift, curl):
    """Pétalo: una gota aplastada, ahuecada a lo ancho, que se abre desde ``base`` y se curva hacia arriba."""
    along = (1 - np.cos(np.linspace(0, math.pi, 84))) / 2
    angle = np.radians(lift + curl * along)
    step = np.diff(along, prepend=0) * length
    out, up = base + np.cumsum(np.cos(angle) * step), np.cumsum(np.sin(angle) * step)
    half = width * np.sin(math.pi * along**0.8) ** 0.85
    thick = 0.03 * np.sin(math.pi * along) ** 0.5
    phi = np.arange(56) * TAU / 56
    side = half[:, None] * np.cos(phi)
    off = thick[:, None] * np.sin(phi) + 0.9 * side**2 / width
    x = out[:, None] - np.sin(angle)[:, None] * off
    z = up[:, None] + np.cos(angle)[:, None] * off
    return _skin(np.stack([x, side, z], axis=-1), poles=(True, True))


def _lotus():
    crowns = [(9, 0.95, 0.3, 0.1, 4, 42), (8, 0.8, 0.27, 0.08, 34, 38), (6, 0.6, 0.22, 0.05, 60, 30)]
    petals = [_move(_quad_sphere(32), shift=(0, 0, 0.12), scale=0.13)]
    for row, (count, *shape) in enumerate(crowns):
        petal = _petal(*shape)
        petals += [_move(petal, _turn("Z", 360 * (k + row / 2) / count)) for k in range(count)]
    return _join(*petals)


def _stellation():
    golden, core = (1 + math.sqrt(5)) / 2, 0.5
    tips = [np.roll((0, a, b * golden), k) for k in range(3) for a in (-1, 1) for b in (-1, 1)]
    tips = _unit(np.array(tips, float))
    corners = _unit(np.array([a + b + c for a, b, c in itertools.combinations(tips, 3) if min(a @ b, b @ c, a @ c) > 0]))
    corners = core * np.unique(corners.round(9), axis=0)
    base = (tips @ corners.T).max()
    spikes = []
    for tip in tips:
        # Las cinco caras de cada punta pasan por ella y por dos vértices seguidos de su base.
        foot = corners[np.argsort(corners @ tip)[-5:]]
        across = np.cross(tip, foot[0])
        foot = foot[np.argsort(np.arctan2(foot @ across, foot @ np.cross(across, tip)))]
        spikes.append((tip, _unit(np.cross(foot - tip, np.roll(foot, -1, axis=0) - tip))))

    def field(p):
        inner = _within([p @ tip - base for tip in tips], 0.012)
        points = [_within([*((p - tip) @ wall for wall in walls), base - 0.05 - p @ tip], 0.014) for tip, walls in spikes]
        return _blend([inner, *points], 0.01)

    return _implicit(field, 1.02, cells=180, rounds=8)


def _gyroscope():
    def hoop(reach, wide=0.095, thick=0.075):
        wall = [(reach - thick, -wide), (reach, -wide), (reach, wide), (reach - thick, wide)]
        profile, normals = _round_corners(wall, 0.034, segments=8)
        return _revolve(profile, closed=True, normals=normals)

    ball = _quad_sphere(56)
    ball = ball._replace(points=0.27 * ball.points, normals=ball.points)
    tilt = _turn("X", 58)
    return _join(hoop(1.0), _move(hoop(0.86), tilt), _move(hoop(0.72), tilt @ _turn("Y", 62)), ball)


def _foil():
    half, thick, rows = 0.8, 0.028, 70
    square = [(-half, -half), (half, -half), (half, half), (-half, half)]
    outline = _even(_round_corners(square, 0.26, segments=24)[0], 0.018)
    along = np.roll(outline, -1, axis=0) - np.roll(outline, 1, axis=0)
    outward = _unit(np.stack([along[:, 1], -along[:, 0]], axis=-1))
    # Dónde está cada anillo sobre la lámina y cuánto se separa de ella.
    face, edge = np.linspace(0, 1, rows), np.linspace(-math.pi / 2, math.pi / 2, 14)[1:-1]
    flat = [face[:, None, None] * outline, outline + thick * np.cos(edge)[:, None, None] * outward, face[::-1, None, None] * outline]
    lift = np.concatenate([np.full(rows, -thick), thick * np.sin(edge), np.full(rows, thick)])[:, None, None]
    x, z = np.moveaxis(np.concatenate(flat), -1, 0)
    # Una onda larga en diagonal y otra suave a través, para que no parezca chapa ondulada.
    first, second = 5.4 * z + 1.4 * x, 2.6 * x - 0.8 * z + 0.6
    wave = 0.22 * np.sin(first) + 0.1 * np.sin(second)
    slope_x = 0.22 * 1.4 * np.cos(first) + 0.1 * 2.6 * np.cos(second)
    slope_z = 0.22 * 5.4 * np.cos(first) - 0.1 * 0.8 * np.cos(second)
    normal = _unit(np.stack([-slope_x, np.ones_like(x), -slope_z], axis=-1))
    return _shell(np.stack([x, wave, z], axis=-1) + lift * normal, poles=(True, True))


def _tower():
    slab = _rounded_hull(np.array(list(itertools.product((-0.54, 0.54), (-0.54, 0.54), (-0.055, 0.055)))), 0.035)
    return _join(*[_move(slab, _turn("Z", 11 * k), (0, 0, 0.205 * (k - 4))) for k in range(9)])


# ---------------------------------------------------------------------------
# tubos: tubo brillante de sección circular
# ---------------------------------------------------------------------------


def _arch():
    path = _drive([(0.8, 0), (0.62 * math.pi, 180), (0.8, 0)], soften=0.7, heading=90)
    return _tube(path, 0.25, sides=112)


def _frame():
    path = _drive([(0.85, 0), (0.55, 90)] * 4, soften=0.5, closed=True)
    return _tube(path, 0.17, closed=True, sides=88)


def _ess():
    path = _drive([(0.18, 0), (1.62, 205), (1.62, -205), (0.18, 0)], soften=0.5, heading=140)
    return _tube(path, 0.2, sides=96)


def _triangle():
    path = _drive([(0.82, 0), (0.78, 120)] * 3, soften=0.6, closed=True)
    return _tube(path, 0.19, closed=True, sides=88)


def _links():
    ring, thick, gap = 0.62, 0.17, 0.045
    circle = _curve(lambda t: (ring * np.cos(TAU * t), ring * np.sin(TAU * t), 0 * t), closed=True)
    offset = np.array([ring - thick - gap, 0, 0])
    flat, upright = circle - offset, circle[:, [0, 2, 1]] + offset
    return _join(*[_tube(path, thick, closed=True, sides=88) for path in (flat, upright)])


def _wave():
    # Lo que oscila es el rumbo, no la altura: las crestas salen redondas y no en pico.
    t = (np.arange(20000) + 0.5) / 20000
    heading = np.radians(84) * np.cos(2 * TAU * t)
    path = np.stack([np.cumsum(np.cos(heading)), 0 * t, np.cumsum(np.sin(heading))], axis=-1) * 4.4 / 20000
    return _tube(path, 0.19, sides=88)


def _pretzel():
    # Media trenza, de la punta al centro de la base; la segunda cifra es la profundidad.
    # Los dos brazos se enroscan media vuelta uno en otro antes de caer por delante de la base.
    twist = [(0.52, -0.3, -0.84), (0.36, -0.22, -0.57), (0.16, 0.03, -0.3), (0, 0.16, -0.08), (-0.155, 0, 0.12), (0, -0.16, 0.32)]
    lobe = [(0.23, -0.1, 0.58), (0.53, -0.02, 0.77), (0.87, 0.02, 0.65), (1.05, 0.04, 0.24), (1.0, 0.06, -0.22), (0.72, 0.06, -0.6), (0.35, 0.06, -0.82)]
    back = [(-0.53, 0.02, 0.77), (-0.23, 0.1, 0.58), (0, 0.16, 0.32), (0.155, 0, 0.12), (0, -0.16, -0.08), (-0.16, -0.12, -0.3), (-0.36, -0.23, -0.57), (-0.52, -0.3, -0.84)]
    mirrored = [(-x, y, z) for x, y, z in lobe[:1:-1]]
    return _tube(_spline(twist + lobe + [(0, 0.06, -0.88)] + mirrored + back), 0.15, sides=88)


def _tangle():
    # Nudo en ocho: el mismo cordón pasa cuatro veces por encima y cuatro por debajo.
    def path(t):
        turn = TAU * t
        reach = 2 + np.cos(2 * turn)
        return reach * np.cos(3 * turn), reach * np.sin(3 * turn), 1.15 * np.sin(4 * turn)

    return _tube(_curve(path, closed=True), 0.5, closed=True, sides=88)


def _lasso():
    # Un trocoide que da una vuelta entera y sigue recto por los dos lados.
    slide, swing = 0.2, 0.75
    turn = np.linspace(-1.35, 1.35, 28) * math.pi
    held = np.clip(turn, -math.pi, math.pi)
    x = slide * held - swing * np.sin(held) + 0.5 * (turn - held)
    return _tube(_spline(np.stack([x, 0.235 * np.tanh(turn), swing * np.cos(held)], axis=-1)), 0.205, sides=96)


def _spiral():
    turns, start = 2.6, 0.13

    def path(t):
        spin, reach = TAU * turns * t, start + (1 - start) * t
        return reach * np.cos(spin), 0 * t, reach * np.sin(spin)

    return _tube(_curve(path), 0.135, sides=80)


def _clip():
    # Tres vueltas de radio creciente: el alambre sale de dentro y acaba por fuera.
    bends = [(radius * math.pi, 180) for radius in (0.27, 0.38, 0.49)]
    path = _drive([(1.0, 0), bends[0], (1.25, 0), bends[1], (1.45, 0), bends[2], (0.95, 0)], soften=0.3, heading=90)
    return _tube(path, 0.1, sides=72)


def _zigzag():
    turn = 118
    bend = 0.24 * math.radians(turn)
    path = _drive([(0.55, 0), (bend, -turn), (0.72, 0), (bend, turn), (0.72, 0), (bend, -turn), (0.55, 0)], soften=0.34, heading=turn / 2)
    return _tube(path, 0.21, sides=104)


# ---------------------------------------------------------------------------
# cromo: metal líquido
# ---------------------------------------------------------------------------


def _asterisk():
    axes = [(math.cos(k * math.pi / 4), 0, math.sin(k * math.pi / 4)) for k in range(4)]

    def field(p):
        return _blend([_bar(p, axis, 0.83, 0.15) for axis in axes], 0.065)

    return _implicit(field, (1.02, 0.36, 1.02), cells=150)


def _moon():
    half = math.radians(128)

    def path(t):
        turn = 2 * t - 1
        bulge = 0.72 + 0.1 * np.cos(math.pi * turn)
        return -bulge * np.cos(half * turn), 0 * t, -0.72 * np.sin(half * turn)

    # Un círculo deformado con funciones suaves da puntas romas sin remate aparte.
    theta = np.linspace(0, math.pi, 260)
    along = np.cos(theta)
    width = np.sin(theta) * (0.12 + 0.27 * (1 - along**2))
    curve = _curve(path)
    distance = (1 - 1.46 * along + 0.46 * along**3) / 2 * _along(curve)[0]
    return _tube(curve, sides=128, stations=(distance, width))


def _sphere():
    return _quad_sphere(96)


def _mercury():
    # Gotas cada vez menores en espiral: se lee como líquido en movimiento y no como un muñeco.
    drops = [
        ((-0.36, 0.0, -0.12), 0.46),
        ((0.27, -0.08, -0.36), 0.32),
        ((0.7, 0.04, 0.0), 0.23),
        ((0.68, 0.1, 0.43), 0.155),
        # Las sueltas van por detrás: delante, su reflejo mancharía el cuello de motas oscuras.
        ((0.28, 0.42, 0.72), 0.105),
        ((-0.12, 0.44, 0.66), 0.075),
    ]

    def field(p):
        return _blend([_ball(p, center, radius) for center, radius in drops], 0.085)

    return _implicit(field, (1.0, 0.6, 0.95), cells=150)


def _blossom():
    # Al revés que la de plastilina, el centro se hunde: los pétalos quedan separados por
    # valles que llegan hasta él y cada uno refleja la escena por su cuenta.
    def field(p):
        petals = _petals(p, 6, 0.57, (0.43, 0.27, 0.315))
        return _blend([_blend(petals, 0.05), _ellipsoid(p, (0, 0, 0), (0.3, 0.15, 0.3))], 0.06)

    return _implicit(field, (1.1, 0.45, 1.1), cells=165)


def _crossing():
    def field(p):
        x, y, z = np.moveaxis(p, -1, 0)
        first = np.hypot(np.hypot(x, z) - 0.8, y) - 0.19
        second = np.hypot(np.hypot(y, z) - 0.8, x) - 0.19
        return _blend([first, second], 0.045)

    return _implicit(field, 1.03, cells=140)


def _spikes():
    # Púas repartidas en espiral por la esfera, que se afinan en curva hasta la punta.
    count = 26
    height = 1 - 2 * (np.arange(count) + 0.5) / count
    spin = np.arange(count) * math.pi * (3 - math.sqrt(5))
    flat = np.sqrt(1 - height**2)
    tips = np.stack([flat * np.cos(spin), flat * np.sin(spin), height], axis=-1)

    def field(p):
        size = np.linalg.norm(p, axis=-1)

        def spike(tip):
            along = p @ tip
            across = np.hypot(np.sqrt(np.maximum(size**2 - along**2, 0)), np.maximum(along - 1, 0))
            # Por detrás del centro la púa se aleja poco a poco: un corte seco dejaría motas en el metal.
            behind = 6 * np.minimum(along, 0) ** 2
            return across - 0.3 * np.clip(1 - along, 0, 1) ** 1.5 - 0.012 + behind

        return _blend_many(itertools.chain([size - 0.42], map(spike, tips)), 0.03)

    return _implicit(field, 1.04, cells=190, rounds=8)


def _butterfly():
    def blade(center, toward, long, wide):
        # Ejes del ala: hacia la punta, el grosor y de lado a lado.
        x, z = np.array(toward) / math.hypot(*toward)
        return (center[0], 0, center[1]), (long, 0.085, wide), ((x, 0, z), (0, 1, 0), (-z, 0, x))

    wing = [
        blade((0.44, 0.36), (0.74, 0.67), 0.56, 0.27),
        blade((0.62, 0.44), (0.3, 0.95), 0.36, 0.3),
        blade((0.34, -0.3), (0.62, -0.78), 0.44, 0.22),
        blade((0.42, -0.44), (0.9, -0.44), 0.28, 0.24),
    ]

    def field(p):
        # Las dos alas son una, vista en un espejo y doblada hacia la cámara.
        side = np.abs(p[..., 0])
        half = np.stack([side, p[..., 1] + 0.34 * side, p[..., 2]], axis=-1)
        body = [_ellipsoid(p, (0, 0, -0.08), (0.075, 0.09, 0.42)), _ball(p, (0, -0.02, 0.36), 0.095)]
        return _blend([_blend([_ellipsoid(half, *shape) for shape in wing], 0.03), *body], 0.022)

    def feeler(side):
        path = [(0.03, -0.04, 0.4), (0.09, -0.07, 0.58), (0.2, -0.12, 0.74), (0.33, -0.18, 0.8)]
        return _tube(_spline(np.array(path) * (side, 1, 1)), lambda u: 0.016 + 0.024 * np.exp(-(((1 - u) / 0.12) ** 2)), sides=40)

    return _join(_implicit(field, (1.08, 0.55, 0.95), cells=190), feeler(-1), feeler(1))


def _gyroid():
    # Un trozo de giroide, la superficie que separa el espacio en dos laberintos iguales.
    wave, wall = 5.2, 0.46

    def field(p):
        size = np.linalg.norm(p, axis=-1)
        # Cerca del borde deja de cambiar hacia fuera: las paredes llegan a la esfera de frente y
        # no en un filo más delgado que la malla.
        reach = np.minimum(size, 1)
        inner = wave * p * ((reach - reach**5 / 5) / np.maximum(size, 1e-9))[..., None]
        (sx, sy, sz), (cx, cy, cz) = (np.moveaxis(f(inner), -1, 0) for f in (np.sin, np.cos))
        # Un valor absoluto sin pico: con él, el canto llevaría un pliegue por el medio.
        level = np.hypot(sx * cy + sy * cz + sz * cx, 0.3)
        sheet = (level - math.hypot(wall, 0.3)) / (1.1 * wave)
        return _within([sheet, size - 1], 0.03)

    return _implicit(field, 1.02, cells=200)


def _torque():
    spin, around = np.arange(900) * TAU / 900, np.arange(160) * TAU / 160
    # Cuatro lomos que dan casi dos vueltas al aro: las cuentas enteras lo cierran solo.
    size = 0.29 * (1 + 0.17 * np.cos(4 * around + 7 * spin[:, None]))
    reach = 0.71 + size * np.cos(around)
    x, y = reach * np.cos(spin)[:, None], reach * np.sin(spin)[:, None]
    return _skin(np.stack([x, y, size * np.sin(around)], axis=-1), closed=True)


def _chain():
    straight, bend, thick = 0.34, 0.34, 0.145
    link = _drive([(straight, 0), (bend * math.pi, 180)] * 2, soften=0.26, closed=True)
    link = link - (link.max(axis=0) + link.min(axis=0)) / 2
    # Cada eslabón entra en el anterior hasta casi tocarlo, girado un cuarto de vuelta.
    apart = np.ptp(link[:, 0]) - 2 * thick - 0.02
    upright = link[:, [0, 2, 1]]
    return _join(*[_tube(path + (k * apart, 0, 0), thick, closed=True, sides=80) for k, path in ((-1, link), (0, upright), (1, link))])


def _jack():
    def field(p):
        arms = [_bar(p, axis, 0.7, 0.115) for axis in np.eye(3)]
        knobs = [_ball(p, sign * 0.76 * axis, 0.25) for axis in np.eye(3) for sign in (-1, 1)]
        return _blend(arms + knobs, 0.05)

    return _implicit(field, 1.04, cells=150)


# ---------------------------------------------------------------------------
# inflado: globo hinchado, con costuras y arrugas
# ---------------------------------------------------------------------------


def _cushion():
    return _balloon(_soften(np.array([(-0.8, -0.8), (0.8, -0.8), (0.8, 0.8), (-0.8, 0.8)]), 0.16))


def _balloon_star():
    angle = np.arange(10) * TAU / 10 + TAU / 4
    reach = np.where(np.arange(10) % 2, 0.6, 1.08)
    star = reach[:, None] * np.stack([np.cos(angle), np.sin(angle)], axis=-1)
    return _balloon(_soften(star, 0.36))


def _heart():
    side, top, lobe, tip = 0.46, 0.3, 0.52, 0.82
    # Dos círculos y las rectas que salen de la punta tangentes a ellos.
    slope = math.atan2(side, top + tip) + math.asin(lobe / math.hypot(side, top + tip))

    def field(p):
        x, z = np.abs(p[:, 0]), p[:, 1]
        lobes = np.hypot(x - side, z - top) - lobe
        point = np.maximum(x * math.cos(slope) - (z + tip) * math.sin(slope), z)
        return np.minimum(lobes, point)

    return _balloon(_soften(_trace(field, 1.4), 0.24))


def _cloud():
    puffs = [((-0.62, -0.2), 0.3), ((-0.2, 0.2), 0.43), ((0.36, 0.1), 0.36), ((0.74, -0.2), 0.28)]

    def field(p):
        base = np.hypot(np.maximum(np.abs(p[:, 0] - 0.06) - 0.66, 0), p[:, 1] + 0.22) - 0.27
        return _blend([_ball(p, c, r) for c, r in puffs] + [base], 0.02)

    return _balloon(_soften(_trace(field, 1.4), 0.16))


def _bolt():
    left = [(-0.16, 1.0), (-0.62, -0.16), (-0.1, -0.16), (-0.34, -1.0)]
    right = [(0.66, 0.24), (0.16, 0.24), (0.5, 1.0)]
    return _balloon(_soften(np.array(left + right), 0.24))


def _pumpkin():
    gores, spacing, tall, wide = 9, 0.03, 2.2, 0.31
    gather = 0.82  # la costura se cose más corta que la tela y la frunce
    # Patrón de un gajo: los dos lados se muestrean igual para poder coserlos vecino con vecino.
    u = np.linspace(0, 1, 2000)
    side = np.stack([wide * np.sin(math.pi * u) ** 0.9, tall * u], axis=-1)
    mark = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(side, axis=0), axis=1))])
    count = round(mark[-1] / spacing)
    place = np.linspace(0, mark[-1], count + 1)
    side = np.stack([np.interp(place, mark, side[:, k]) for k in range(2)], axis=-1)
    outline = np.vstack([side, side[-2:0:-1] * (-1, 1)])
    flat, triangles = _triangulate(outline, spacing)

    # Índices globales: dos polos, una costura por gajo y el interior de cada uno.
    seam, inner = count - 1, len(flat) - 2 * count
    index = np.empty((gores, len(flat)), int)
    for k in range(gores):
        index[k, 0], index[k, count] = 0, 1
        index[k, 1:count] = 2 + ((k + 1) % gores) * seam + np.arange(seam)
        index[k, count + 1 : 2 * count] = (2 + k * seam + np.arange(seam))[::-1]
        index[k, 2 * count :] = 2 + gores * seam + k * inner + np.arange(inner)

    # Arranca ya sobre un elipsoide, con una pizca de ruido para que no se arrugue a compás.
    level = flat[:, 1] / tall
    half = np.maximum(wide * np.sin(math.pi * level) ** 0.9, 1e-9)
    points = np.empty((index.max() + 1, 3))
    for k in range(gores):
        turn = TAU * (k + 0.5 + 0.5 * np.clip(flat[:, 0] / half, -1, 1)) / gores
        ring, height = 0.8 * np.sin(math.pi * level), -0.5 * np.cos(math.pi * level)
        points[index[k]] = np.stack([ring * np.cos(turn), ring * np.sin(turn), height], axis=-1)
    points += np.random.default_rng(3).normal(0, 0.06 * spacing, points.shape)

    skin = np.vstack([index[k][triangles] for k in range(gores)])
    edges, wings = _hinges(triangles)
    border = 2 * count
    sewn = (edges < border).all(axis=1) & np.isin(np.abs(edges[:, 0] - edges[:, 1]), (1, border - 1))

    def length(pairs):
        return np.linalg.norm(flat[pairs[:, 0]] - flat[pairs[:, 1]], axis=1)

    links = [(index[k][edges], length(edges) * np.where(sewn, gather, 1.05), 1.0) for k in range(gores)]
    links.append((np.array([[0, 1]]), np.array([0.34]), 0.5))  # el tirante que hunde el centro
    bends = [(index[k][wings], length(wings) * 1.05, 0.5) for k in range(gores)]

    # Cada gajo se queda entre los planos de sus dos costuras: los vecinos se aprietan sin cruzarse.
    turn = TAU * np.arange(gores) / gores
    plane = np.stack([-np.sin(turn), np.cos(turn), 0 * turn], axis=-1)
    owner = np.repeat(np.arange(gores), inner)
    left, right, across = plane[owner], plane[(owner + 1) % gores], np.repeat(plane, seam, axis=0)
    stitch = slice(2, 2 + gores * seam)
    sheet = slice(2 + gores * seam, None)

    def dot(p, n):
        return np.einsum("ij,ij->i", p, n)[:, None]

    def hold(p):
        p[stitch] -= dot(p[stitch], across) * across
        p[sheet] += np.maximum(0.004 - dot(p[sheet], left), 0) * left
        p[sheet] -= np.maximum(0.004 + dot(p[sheet], right), 0) * right

    points = _inflate(points, skin, links, bends, hold)
    points, skin = _refine(points, skin)
    return Surface(points, [skin])


def _circle(radius, clockwise=False):
    angle = np.arange(720) * TAU / 720 * (-1 if clockwise else 1)
    return radius * np.stack([np.cos(angle), np.sin(angle)], axis=-1)


def _float():
    return _balloon(_circle(1.0), hole=_circle(0.27, clockwise=True))


def _balloon_flower():
    def field(p):
        spin = (np.arange(5) + 0.25) * TAU / 5
        petals = [_ball(p, (0.6 * math.cos(a), 0.6 * math.sin(a)), 0.4) for a in spin]
        return np.minimum.reduce([*petals, _ball(p, (0, 0), 0.5)])

    return _balloon(_soften(_trace(field, 1.2), 0.14))


def _party_balloon():
    knot = [(0, -1.2), (0.1, -1.225), (0.165, -1.18), (0.1, -1.11), (0.06, -1.04)]
    skin = _turned(knot + [(0.15, -0.9), (0.38, -0.62), (0.66, -0.22), (0.81, 0.2), (0.76, 0.61), (0.47, 0.94), (0, 1.07)], rows=360)
    # El látex se frunce donde lo aprieta el nudo.
    x, y, z = skin.points.T
    pucker = 1 + 0.12 * np.cos(13 * np.arctan2(y, x)) * np.exp(-(((z + 0.96) / 0.13) ** 2))
    return skin._replace(points=np.stack([x * pucker, y * pucker, z], axis=-1))


def _crown():
    band = [(-0.86, -0.62), (0.86, -0.62)]
    points = [(1.04, 0.5), (0.46, 0.02), (0, 0.82), (-0.46, 0.02), (-1.04, 0.5)]
    return _balloon(_soften(np.array(band + points), 0.24))


def _bubble():
    def field(p):
        x, z = p.T
        box = np.hypot(np.maximum(np.abs(x) - 0.4, 0), np.maximum(np.abs(z) - 0.12, 0)) - 0.62
        beak = np.maximum.reduce([z, -0.98 * x - 0.2 * z - 0.86, 0.8 * x - 0.6 * z - 0.24])
        return np.minimum(box, beak)

    # Con la costura fruncida las arrugas se reparten; si no, el contorno redondo se abolla por cuatro sitios.
    return _balloon(_soften(_trace(field, 1.8), 0.2), gather=0.84)


def _candy():
    side = [(0.98, -0.5), (1.02, 0.5), (0.5, 0.13)]
    arc = np.linspace(0.3, math.pi - 0.3, 60)
    top = [(0.56 * math.cos(a), 0.56 * math.sin(a)) for a in arc]
    half = side + top
    return _balloon(_soften(np.array(half + [(-x, -z) for x, z in half]), 0.16))


# ---------------------------------------------------------------------------
# Catálogo
# ---------------------------------------------------------------------------


def _pose(spin=0.0, tilt=0.0, roll=0.0):
    """Giro XYZ equivalente a girar sobre su eje Z, volcar hacia la cámara y ladear."""
    turn = Matrix.Rotation(math.radians(roll), 3, "Y")
    turn = turn @ Matrix.Rotation(math.radians(tilt), 3, "X") @ Matrix.Rotation(math.radians(spin), 3, "Z")
    return tuple(round(math.degrees(a), 2) for a in turn.to_euler("XYZ"))


_MODELS = {
    "glass": {
        "cube": (_cube, _pose(33, 28, -8)),
        "spring": (_spring, _pose(150, 20, 28)),
        "pipe": (_pipe, _pose(0, 48, 28)),
        "gem": (_gem, _pose(28, 16, 14)),
        "prism": (_prism, _pose(12, 24, 34)),
        "ring": (_ring, _pose(0, 58, 24)),
        "diamond": (_diamond, _pose(10, 17, 16)),
        "column": (_column, _pose(10, 16, 24)),
        "bowl": (_bowl, _pose(0, 48, 22)),
        "bubbles": (_bubbles, _pose(0, 0, 0)),
        "pyramid": (_pyramid, _pose(32, 16, -12)),
        "dodecahedron": (_dodecahedron, _pose(14, 20, 10)),
    },
    "pearl": {
        "trefoil": (_trefoil, _pose(10, 62, 12)),
        "geode": (_geode, _pose(20, 14, 8)),
        "drop": (_drop, _pose(-20, 12, 14)),
        "hook": (_hook, _pose(-32, 14, -20)),
        "lens": (_lens, _pose(0, 58, 26)),
        "capsule": (_capsule, _pose(0, 22, 40)),
        "infinity": (_infinity, _pose(-24, 16, -18)),
        "clover": (_clover, _pose(-26, 14, 32)),
        "planet": (_planet, _pose(0, 24, 24)),
        "ripple": (_ripple, _pose(0, 52, -24)),
        "hourglass": (_hourglass, _pose(0, 24, 28)),
        "bead": (_sphere, _pose(0, 0, 0)),
    },
    "clay": {
        "knot": (_knot, _pose(10, 60, 0)),
        "twist": (_twist, _pose(0, 52, 20)),
        "daisy": (_daisy, _pose(-28, 14, 10)),
        "snail": (_snail, _pose(40, 24, 14)),
        "plus": (_plus, _pose(32, 18, -16)),
        "pebble": (_pebble, _pose(20, 38, 16)),
        "cursor": (_cursor, _pose(24, 8, -32)),
        "dice": (_dice, _pose(-36, 28, 10)),
        "meringue": (_meringue, _pose(-30, 14, 8)),
        "mushroom": (_mushroom, _pose(0, 10, 16)),
        "rainbow": (_rainbow, _pose(-26, 12, 8)),
        "cairn": (_cairn, _pose(14, 12, -8)),
    },
    "hologram": {
        "ribbon": (_ribbon, _pose(30, 50, 14)),
        "pleats": (_pleats, _pose(0, 56, 22)),
        "sparkle": (_sparkle, _pose(-32, 12, -10)),
        "polyhedron": (_football, _pose(14, 18, 8)),
        "spindle": (_spindle, _pose(0, 24, 26)),
        "cone": (_cone, _pose(0, -20, 24)),
        "lotus": (_lotus, _pose(12, 42, 8)),
        "stellation": (_stellation, _pose(12, 16, 8)),
        "gyroscope": (_gyroscope, _pose(20, 66, 16)),
        "corkscrew": (_corkscrew, _pose(20, 18, 30)),
        "foil": (_foil, _pose(38, 14, 16)),
        "tower": (_tower, _pose(24, 24, -20)),
    },
    "tubes": {
        "links": (_links, _pose(24, 34, -28)),
        "ess": (_ess, _pose(-28, 10, 10)),
        "wave": (_wave, _pose(-28, 14, -16)),
        "arch": (_arch, _pose(34, 12, -12)),
        "frame": (_frame, _pose(-30, 14, 8)),
        "triangle": (_triangle, _pose(30, 14, -8)),
        "pretzel": (_pretzel, _pose(-20, 10, 10)),
        "tangle": (_tangle, _pose(16, 58, 14)),
        "lasso": (_lasso, _pose(-22, 12, -20)),
        "spiral": (_spiral, _pose(-28, 14, 20)),
        "clip": (_clip, _pose(-28, 10, 28)),
        "zigzag": (_zigzag, _pose(26, 12, -24)),
    },
    "inflated": {
        "star": (_balloon_star, _pose(-24, 12, 8)),
        "heart": (_heart, _pose(28, 10, -10)),
        "pumpkin": (_pumpkin, _pose(8, 32, 14)),
        "cloud": (_cloud, _pose(-24, 12, 6)),
        "bolt": (_bolt, _pose(-28, 8, 8)),
        "cushion": (_cushion, _pose(30, 18, -14)),
        "float": (_float, _pose(20, 34, 12)),
        "flower": (_balloon_flower, _pose(-26, 12, 10)),
        "balloon": (_party_balloon, _pose(0, 8, 16)),
        "crown": (_crown, _pose(-22, 10, -10)),
        "bubble": (_bubble, _pose(24, 10, -8)),
        "candy": (_candy, _pose(-20, 12, -24)),
    },
    "chrome": {
        "mercury": (_mercury, _pose(-15, 10, 0)),
        "crossing": (_crossing, _pose(20, 38, 22)),
        "asterisk": (_asterisk, _pose(-32, 16, 10)),
        "blossom": (_blossom, _pose(30, 18, -8)),
        "moon": (_moon, _pose(-28, 10, 18)),
        "sphere": (_sphere, _pose(0, 0, 0)),
        "spikes": (_spikes, _pose(20, 24, 10)),
        "butterfly": (_butterfly, _pose(-18, 14, 18)),
        "gyroid": (_gyroid, _pose(20, 26, 10)),
        "torque": (_torque, _pose(0, 48, 24)),
        "chain": (_chain, _pose(0, 40, -32)),
        "jack": (_jack, _pose(32, 26, 12)),
    },
}

# Nombres de cada juego (dos tandas, cada una de más a menos llamativa) y giro XYZ en grados con el que mejor se ve cada pieza.
SETS: dict[str, list[str]] = {set_id: list(models) for set_id, models in _MODELS.items()}
POSES: dict[tuple[str, str], tuple[float, float, float]] = {
    (set_id, name): pose for set_id, models in _MODELS.items() for name, (_, pose) in models.items()
}


def build(set_id: str, name: str) -> bpy.types.Object:
    """Crea la pieza en la escena actual, centrada en su esfera envolvente y con radio 1."""
    surface = _MODELS[set_id][name][0]()
    center, radius = _enclosing_ball(surface.points)
    surface = surface._replace(points=(surface.points - center) / radius)
    if _volume(surface) < 0:
        surface = surface._replace(faces=[f[:, ::-1] for f in surface.faces])
    mesh = _to_mesh(f"{set_id}-{name}", surface)
    obj = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj
