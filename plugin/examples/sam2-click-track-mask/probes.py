"""Silent-failure probes: what the predictor accepts and answers. Booleans are diffed; numbers go to output/."""
import json, shutil, sys, warnings
from pathlib import Path
import numpy as np
import torch
from PIL import Image
from check import iou
from track import build, track

warnings.filterwarnings("ignore", message="(?s).*post-processing.*")


def clip(root, name, sources):
    """A folder of frames from {filename: source path}; PNG names are re-encoded."""
    folder = root / name
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)
    for target, source in sources.items():
        Image.open(source).save(folder / target, **({"quality": 95} if target.endswith(".jpg") else {}))
    return folder


def error_of(action):
    try:
        action()
    except Exception as error:
        return type(error).__name__
    return None


def main(checkpoint, clips, run, out):
    work = out / "probes"
    frames = [clips / "clean" / "frames" / f"{t:05d}.jpg" for t in range(24)]
    truth = np.load(clips / "clean" / "truth.npz")["a"]
    click = json.loads((clips / "scene.json").read_text())["clean"]["click"]
    predictor = build(checkpoint)
    one = clip(work, "one", {"00000.jpg": frames[0]})
    seen, facts = {}, {}

    def ask(points, labels, folder=one, model=None):
        return track(model or predictor, folder, points, labels)

    single = ask([click], [1])
    facts["single_frame_clip_works"] = bool(single.shape[0] == 1 and iou(single > 0, truth[:1])[0] >= 0.9)
    for name, point, label in [("background_click", [320, 40], 1), ("outside_click", [1000, 1000], 1), ("negative_only", click, 0)]:
        mask = ask([point], [label])[0] > 0
        seen[name] = {"area": int(mask.sum()), "iou_with_object": round(float(iou(mask[None], truth[:1])[0]), 3)}
        facts[f"{name}_no_error_and_{'near_whole_frame' if name == 'background_click' else 'empty_mask'}"] = bool(mask.mean() > 0.9 if name == "background_click" else not mask.any())
    facts["logits_cast_to_bool_selects_over_90_percent"] = bool(single[0].astype(bool).mean() > 0.9)

    untrained = ask([click], [1], model=build(None))[0] > 0
    seen["no_checkpoint"] = {"area": int(untrained.sum()), "iou": round(float(iou(untrained[None], truth[:1])[0]), 3)}
    facts["no_checkpoint_runs_and_is_wrong"] = bool(iou(untrained[None], truth[:1])[0] < 0.5)

    gaps = clip(work, "gaps", {"0.jpg": frames[0], "1.jpg": frames[1], "9.jpg": frames[9]})
    facts["numbering_gaps_accepted"] = bool(len(ask([click], [1], gaps)) == 3)
    mixed = clip(work, "mixed", {"00000.jpg": frames[0], "00001.png": frames[1], "00002.jpg": frames[2]})
    facts["png_in_jpeg_folder_skipped_silently"] = bool(len(ask([click], [1], mixed)) == 2)
    seen["png_only"] = error_of(lambda: predictor.init_state(str(clip(work, "png", {"00000.png": frames[0]}))))
    seen["prefixed_names"] = error_of(lambda: predictor.init_state(str(clip(work, "named", {"frame_00000.jpg": frames[0]}))))
    facts["png_only_and_prefixed_names_raise"] = bool(seen["png_only"] and seen["prefixed_names"])

    odd = work / "odd"
    shutil.rmtree(odd, ignore_errors=True)
    odd.mkdir(parents=True)
    Image.open(frames[0]).crop((0, 0, 383, 287)).save(odd / "00000.jpg", quality=95)
    mask = ask([click], [1], odd) > 0
    facts["odd_size_returned_at_input_size"] = bool(mask.shape == (1, 287, 383) and iou(mask, truth[:1, :287, :383])[0] >= 0.9)

    def negative_frame():
        state = predictor.init_state(str(clip(work, "two", {"00000.jpg": frames[0], "00001.jpg": frames[1]})))
        predictor.add_new_points_or_box(state, frame_idx=-1, obj_id=1, points=[click], labels=[1])

    seen["frame_minus_one"] = error_of(negative_frame)
    facts["negative_frame_index_accepted"] = seen["frame_minus_one"] is None

    leave = np.load(run / "leave.npz")["masks"]
    gone_truth = np.load(clips / "leave" / "truth.npz")["a"]
    absent = ~gone_truth.any(axis=(1, 2))
    returned = iou(leave, gone_truth)[18:]
    seen["leave"] = {"max_area_while_absent": int(leave[absent].sum(axis=(1, 2)).max()), "min_iou_after_return": round(float(returned.min()), 4)}
    facts["leave_and_return_recovered"] = bool(seen["leave"]["max_area_while_absent"] <= 50 and returned.min() >= 0.9)

    lost = np.load(run / "occlusion.npz")["masks"]
    hidden_truth = np.load(clips / "occlusion" / "truth.npz")["a"]
    facts["occlusion_never_reacquired_while_fully_visible"] = bool(lost[20:].sum() == 0 and hidden_truth[20:].sum(axis=(1, 2)).min() > 5000)

    state = predictor.init_state(str(clips / "occlusion" / "frames"))
    rows, cols = np.nonzero(hidden_truth[18])
    for frame, point in [(0, click), (18, [round(float(cols.mean())), round(float(rows.mean()))])]:
        predictor.add_new_points_or_box(state, frame_idx=frame, obj_id=1, points=[point], labels=[1])
    again = np.stack([o[0, 0].numpy() > 0 for _, _, o in predictor.propagate_in_video(state, start_frame_idx=0)])
    scores = iou(again, hidden_truth)
    seen["second_click"] = {"mean": round(float(scores.mean()), 4), "min": round(float(scores.min()), 4), "min_frame": int(scores.argmin()),
                            "per_frame": [round(float(s), 3) for s in scores]}
    facts["second_click_recovers_frames_16_to_23"] = bool(scores[16:].min() >= 0.9)

    (out / "probes.json").write_text(json.dumps(facts, indent=1, sort_keys=True) + "\n")
    (out / "probes-observed.json").write_text(json.dumps(seen) + "\n")
    print(json.dumps(facts))
    print(json.dumps(seen))


if __name__ == "__main__":
    with torch.inference_mode():
        main(sys.argv[1], *(Path(p) for p in sys.argv[2:5]))
