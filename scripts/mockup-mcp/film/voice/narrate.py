"""Narra un guion con el narrador local de reels-motion-ai, sin modificarlo.

Uso: python -I narrate.py <reels-motion-ai> <carpeta con script.md> [<voz.wav> <voz.txt>]
Con voz.wav y voz.txt sustituye la voz de referencia; sin ellas usa la del canal.
"""
import importlib.util
import os
import sys
import types
from pathlib import Path

sys.dont_write_bytecode = True
reels, folder = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
spec = importlib.util.spec_from_file_location("narrator", reels / "scripts/voice/narrate_local.py")
narrator = importlib.util.module_from_spec(spec)
spec.loader.exec_module(narrator)
if len(sys.argv) > 4:
    narrator.REF_AUDIO, narrator.REF_TEXT = Path(sys.argv[3]).resolve(), Path(sys.argv[4]).resolve()
# La gestión de tomas del canal no hace falta: cada narración tiene su propia carpeta.
narrator.load_takes = lambda: types.SimpleNamespace(find_take=lambda root, path: path)
os.chdir(reels)
sys.argv = ["narrate_local.py", str(folder)]
narrator.main()
