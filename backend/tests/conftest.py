import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.setdefault("QD_DATABASE_URL", "sqlite:///./test_quantdrift.db")
os.environ.setdefault("QD_DATA_SOURCE", "mock")
