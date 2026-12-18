import os
import sys
from importlib.metadata import version

from openpixl import OpenPixl, OpenPixlError

api_key = os.environ.get("OPENPIXL_API_KEY")

if not api_key:
    sys.exit("Set OPENPIXL_API_KEY before running this package test.")

print("openpixl version:", version("openpixl"))

openpixl = OpenPixl(api_key=api_key)
session = None

try:
    session = openpixl.session.create(
        model="openai/gpt-image-2.5-sunburst",
        config={"aspect_ratio": "1:1", "quality": "low"},
    )

    result = session.generate("A single red bicycle leaning against a pale blue wall")
    if not result.image.url:
        raise RuntimeError("The production API returned no image URL.")

    state = session.get_state()
    if len(state.generations) != 1:
        raise RuntimeError(f"Expected 1 generation in session history, got {len(state.generations)}.")

    print("Production API smoke test passed.")
    print("Image:", result.image.url)
    print("Amount charged:", result.usage.credits)
except OpenPixlError as error:
    sys.exit(f"OpenPixl API error (HTTP {error.status_code}): {error}")
finally:
    if session:
        session.destroy()
