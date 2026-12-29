"""Track one object from one prompt on frame 0 and save the returned mask logits."""
import argparse
from pathlib import Path
import numpy as np
from sam2.build_sam import build_sam2_video_predictor

CONFIG = "configs/sam2.1/sam2.1_hiera_t.yaml"


def build(checkpoint, device="cpu"):
    return build_sam2_video_predictor(CONFIG, checkpoint, device=device)


def track(predictor, frames, points, labels):
    """Return float logits [T, H, W]; a pixel belongs to the object where logit > 0."""
    state = predictor.init_state(video_path=str(frames))
    predictor.add_new_points_or_box(state, frame_idx=0, obj_id=1, points=points, labels=labels)
    logits = [out[0, 0].float().cpu().numpy() for _, _, out in predictor.propagate_in_video(state)]
    return np.stack(logits)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("checkpoint")
    parser.add_argument("clips", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("cases", nargs="+")
    args = parser.parse_args()
    import json
    scene = json.loads((args.clips / "scene.json").read_text())
    predictor = build(args.checkpoint)
    args.out.mkdir(parents=True, exist_ok=True)
    for case in args.cases:
        logits = track(predictor, args.clips / case / "frames", [scene[case]["click"]], [1])
        np.savez_compressed(args.out / f"{case}.npz", masks=logits > 0, logits=logits.astype(np.float16))
