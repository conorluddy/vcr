"""Draw every frame into the folder named on the command line; `reverse` draws them last to first."""
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

calls = []
sys.addaudithook(lambda event, args: calls.append(event) if event.startswith("socket.") and event != "socket.__new__" else None)

sys.path.insert(0, str(Path(__file__).parent))
import sky  # noqa: E402

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
step = -1 if "reverse" in sys.argv else 1
scene, base = sky.Sky(), sky.background()
for i in list(range(sky.FRAMES))[::step]:
    sky.frame(scene, i, base).save(out / f"sky-{i:03d}.png", compress_level=1)
for i in list(range(28))[::step]:
    when = datetime(2024, 1, 11, 18, tzinfo=timezone.utc) + i * timedelta(days=1)
    sky.phase_disc(scene, when).save(out / f"moon-{i:03d}.png")
(out / "network.json").write_text(json.dumps(calls))
