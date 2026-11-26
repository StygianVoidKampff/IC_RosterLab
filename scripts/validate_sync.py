"""Validate normalized account data from stdin without emitting account contents."""
import json
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.model import validate
try:
    validate(json.load(sys.stdin))
except Exception:
    sys.exit(1)
print('valid')
