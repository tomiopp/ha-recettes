import sys
from pathlib import Path

# Import direct de modele et photo, sans exécuter __init__.py (qui demande Home Assistant).
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "custom_components" / "recettes"))
