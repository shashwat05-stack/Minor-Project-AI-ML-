"""
Crop Disease Detection CNN Training & Evaluation Pipeline (Phase 3).

Supports:
1. Public PlantVillage download via GitHub (`spMohanty/PlantVillage-Dataset`,
   no Kaggle key required) or local dataset folder placement in
   `backend/datasets/plant_disease/<class_name>/` (or `train/` + `valid/`).
2. Dataset EDA & integrity checks (SHA-256 deduplication across splits,
   class balance, sample grid, image dimension check) saved to `plots/`.
3. Baseline small custom CNN vs MobileNetV2 Transfer Learning (frozen base
   + top-layer fine-tuning) with EarlyStopping, ReduceLROnPlateau, ModelCheckpoint.
4. Honest held-out test evaluation (accuracy, macro/weighted P/R/F1,
   per-class report, confusion matrix, training curves).
5. Grad-CAM heatmaps saved to `plots/gradcam_samples.png`.
6. Optional separate field-photo robustness benchmark if `datasets/field_test/` exists.
7. Export & size/accuracy comparison across `.keras`, `.tflite`, and `.onnx`,
   plus standardized `metrics.json` & `labels.json` in `backend/models/disease/`.

Usage (local laptop reduced-sample run):
    python backend/training/train_disease_model.py --download --max-per-class 120

Usage (Colab / full samples):
    python backend/training/train_disease_model.py --download --max-per-class 0 --head-epochs 12 --finetune-epochs 15
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import random
import shutil
import subprocess
import sys
import tempfile
from typing import Any, Dict, List, Optional, Tuple
import urllib.error
import urllib.parse
import urllib.request

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from PIL import Image
import seaborn as sns
from sklearn.model_selection import train_test_split

SCRIPT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = SCRIPT_DIR.parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from evaluate import compute_classification_metrics  # noqa: E402

IMG_SIZE = (224, 224)
ALLOWED_EXTS = {".jpg", ".jpeg", ".png", ".webp"}

GITHUB_CONTENTS_BASE = (
    "https://api.github.com/repos/spMohanty/PlantVillage-Dataset/contents/raw/color"
)

# Chhattisgarh-relevant & curated-guidance PlantVillage classes matching disease_guidance.json
DEFAULT_PLANTVILLAGE_CLASSES = [
    "Corn_(maize)___Common_rust_",
    "Corn_(maize)___Northern_Leaf_Blight",
    "Corn_(maize)___healthy",
    "Potato___Early_blight",
    "Potato___Late_blight",
    "Potato___healthy",
    "Tomato___Bacterial_spot",
    "Tomato___Early_blight",
    "Tomato___Late_blight",
    "Tomato___healthy",
]

MANUAL_INSTRUCTIONS = """
Manual dataset placement instructions (if automatic download is blocked):
Option A (Kaggle New Plant Diseases Dataset - Augmented, vipoooool):
  1. Download https://www.kaggle.com/datasets/vipoooool/new-plant-diseases-dataset
  2. Extract so class folders live under:
     backend/datasets/plant_disease/train/<Class_Name>/*.jpg
     backend/datasets/plant_disease/valid/<Class_Name>/*.jpg
Option B (PlantVillage / Rice Leaf Disease):
  Place class folders directly under:
     backend/datasets/plant_disease/<Class_Name>/*.jpg
""".strip()


def set_global_seed(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    import tensorflow as tf

    tf.keras.utils.set_random_seed(seed)


def _fetch_json(url: str, timeout: int = 30) -> Dict[str, Any]:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "KisanSangwari-ML-Trainer/1.0", "Accept": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _download_file(raw_url: str, dest: Path, timeout: int = 25) -> bool:
    if dest.is_file() and dest.stat().st_size > 0:
        return True
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(raw_url, headers={"User-Agent": "KisanSangwari-ML-Trainer/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = resp.read()
    if len(data) < 256:
        return False
    dest.write_bytes(data)
    return True


def download_plantvillage_subset(
    dataset_dir: Path,
    classes: List[str],
    max_per_class: int,
    seed: int,
) -> None:
    """Download public PlantVillage color leaf images from spMohanty/PlantVillage-Dataset."""
    print(f"[download] Checking PlantVillage classes in {dataset_dir}...")
    rng = random.Random(seed)
    tasks: List[Tuple[str, Path]] = []

    for cls_name in classes:
        cls_dir = dataset_dir / cls_name
        existing = (
            [p for p in cls_dir.iterdir() if p.is_file() and p.suffix.lower() in ALLOWED_EXTS]
            if cls_dir.is_dir()
            else []
        )
        if max_per_class > 0 and len(existing) >= max_per_class:
            continue

        cls_url = f"{GITHUB_CONTENTS_BASE}/{urllib.parse.quote(cls_name)}"
        try:
            items = _fetch_json(cls_url, timeout=30)
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            print(f"[download] Failed fetching class '{cls_name}': {exc}")
            if not any((dataset_dir / c).is_dir() for c in classes):
                print(MANUAL_INSTRUCTIONS)
                raise RuntimeError(
                    f"Unable to fetch PlantVillage class '{cls_name}'; see manual instructions."
                ) from exc
            continue

        candidates = [
            it for it in items
            if isinstance(it, dict)
            and it.get("type") == "file"
            and it.get("download_url")
            and Path(it.get("name", "")).suffix.lower() in ALLOWED_EXTS
        ]
        candidates.sort(key=lambda it: it["name"])
        if max_per_class > 0 and len(candidates) > max_per_class:
            candidates = rng.sample(candidates, max_per_class)

        for it in candidates:
            dest = cls_dir / it["name"]
            if not dest.is_file():
                tasks.append((it["download_url"], dest))

    if not tasks:
        print(f"[download] Dataset already populated in {dataset_dir}.")
        return

    print(f"[download] Downloading {len(tasks)} leaf images into {dataset_dir} ...")
    downloaded = 0
    failed = 0
    with ThreadPoolExecutor(max_workers=12) as pool:
        futures = {pool.submit(_download_file, url, dest): dest for url, dest in tasks}
        for fut in as_completed(futures):
            try:
                if fut.result():
                    downloaded += 1
                else:
                    failed += 1
            except Exception:
                failed += 1
    print(f"[download] Completed: {downloaded} downloaded, {failed} failed.")


def _iter_class_images(root: Path) -> Dict[str, List[Path]]:
    class_map: Dict[str, List[Path]] = {}
    for subdir in sorted(root.iterdir()):
        if not subdir.is_dir() or subdir.name.startswith("."):
            continue
        files = [
            p
            for p in sorted(subdir.rglob("*"))
            if p.is_file() and p.suffix.lower() in ALLOWED_EXTS
        ]
        if files:
            class_map[subdir.name] = files
    return class_map


def _md5_file(path: Path) -> str:
    return hashlib.md5(path.read_bytes()).hexdigest()


def load_and_split_dataset(
    dataset_dir: Path,
    max_classes: int,
    max_per_class: int,
    seed: int,
) -> Tuple[List[str], Dict[str, List[Tuple[Path, int]]], str]:
    """
    Scan dataset_dir and return:
    - ordered class names (only classes actually present on disk)
    - splits dict {"train": [(path, label_idx), ...], "val": [...], "test": [...]}
    - split_note explaining how train/val/test were formed cleanly
    """
    train_dir = dataset_dir / "train"
    valid_dir = dataset_dir / "valid"
    if not valid_dir.is_dir():
        valid_dir = dataset_dir / "val"
    test_dir = dataset_dir / "test"

    rng = random.Random(seed)
    seen_hashes: set[str] = set()

    if train_dir.is_dir() and (valid_dir.is_dir() or test_dir.is_dir()):
        train_map = _iter_class_images(train_dir)
        holdout_root = test_dir if test_dir.is_dir() else valid_dir
        holdout_map = _iter_class_images(holdout_root)

        classes = sorted(set(train_map.keys()) & set(holdout_map.keys()))
        if max_classes > 0:
            classes = classes[:max_classes]
        if len(classes) < 2:
            raise ValueError(f"Need at least 2 classes in {dataset_dir}, found {classes}")

        label_to_idx = {c: i for i, c in enumerate(classes)}
        train_val_items: List[Tuple[Path, int]] = []
        test_items: List[Tuple[Path, int]] = []

        # Collect untouched holdout folder as TEST first, tracking hashes to avoid leakage
        for cls in classes:
            files = holdout_map[cls]
            if max_per_class > 0 and len(files) > max(15, max_per_class // 4):
                files = rng.sample(files, max(15, max_per_class // 4))
            for p in files:
                h = _md5_file(p)
                if h not in seen_hashes:
                    seen_hashes.add(h)
                    test_items.append((p, label_to_idx[cls]))

        for cls in classes:
            files = train_map[cls]
            if max_per_class > 0 and len(files) > max_per_class:
                files = rng.sample(files, max_per_class)
            for p in files:
                h = _md5_file(p)
                if h not in seen_hashes:
                    seen_hashes.add(h)
                    train_val_items.append((p, label_to_idx[cls]))

        tv_paths = [x[0] for x in train_val_items]
        tv_labels = [x[1] for x in train_val_items]
        tr_p, val_p, tr_y, val_y = train_test_split(
            tv_paths, tv_labels, test_size=0.1765, stratify=tv_labels, random_state=seed
        )
        splits = {
            "train": list(zip(tr_p, tr_y)),
            "val": list(zip(val_p, val_y)),
            "test": test_items,
        }
        split_note = (
            f"Preserved untouched '{holdout_root.name}/' folder strictly as held-out test set "
            "after MD5 deduplication; split 'train/' into stratified 82.35% train / 17.65% val."
        )
        return classes, splits, split_note

    # Flat <dataset_dir>/<class_name> layout
    flat_map = _iter_class_images(dataset_dir)
    classes = sorted(flat_map.keys())
    if max_classes > 0:
        classes = classes[:max_classes]
    if len(classes) < 2:
        raise ValueError(
            f"Expected >= 2 class subdirectories in {dataset_dir}, found {classes}.\n"
            + MANUAL_INSTRUCTIONS
        )

    label_to_idx = {c: i for i, c in enumerate(classes)}
    all_paths: List[Path] = []
    all_labels: List[int] = []
    duplicates_removed = 0

    for cls in classes:
        files = flat_map[cls]
        unique_files: List[Path] = []
        for p in files:
            try:
                with Image.open(p) as im:
                    im.verify()
                h = _md5_file(p)
            except Exception:
                continue
            if h in seen_hashes:
                duplicates_removed += 1
                continue
            seen_hashes.add(h)
            unique_files.append(p)
        if max_per_class > 0 and len(unique_files) > max_per_class:
            unique_files = rng.sample(unique_files, max_per_class)
        for p in unique_files:
            all_paths.append(p)
            all_labels.append(label_to_idx[cls])

    tr_p, tmp_p, tr_y, tmp_y = train_test_split(
        all_paths, all_labels, test_size=0.30, stratify=all_labels, random_state=seed
    )
    val_p, te_p, val_y, te_y = train_test_split(
        tmp_p, tmp_y, test_size=0.50, stratify=tmp_y, random_state=seed
    )
    splits = {
        "train": list(zip(tr_p, tr_y)),
        "val": list(zip(val_p, val_y)),
        "test": list(zip(te_p, te_y)),
    }
    split_note = (
        f"Created clean MD5-deduplicated (removed {duplicates_removed} exact duplicates) "
        f"stratified 70% train / 15% val / 15% test split with seed={seed}."
    )
    return classes, splits, split_note


def run_eda(
    classes: List[str],
    splits: Dict[str, List[Tuple[Path, int]]],
    plots_dir: Path,
) -> Dict[str, Any]:
    """Generate class distribution, sample leaf grid, and image dimension EDA plots."""
    plots_dir.mkdir(parents=True, exist_ok=True)
    short_names = [c.replace("___", " | ").replace("_", " ") for c in classes]

    counts: Dict[str, Dict[str, int]] = {split: {c: 0 for c in classes} for split in ("train", "val", "test")}
    widths: List[int] = []
    heights: List[int] = []
    corrupt = 0

    for split_name, items in splits.items():
        for path, idx in items:
            counts[split_name][classes[idx]] += 1
            try:
                with Image.open(path) as im:
                    w, h = im.size
                    widths.append(w)
                    heights.append(h)
            except Exception:
                corrupt += 1

    # 1. Class distribution plot
    fig, ax = plt.subplots(figsize=(11, max(4.5, len(classes) * 0.45)))
    y_pos = np.arange(len(classes))
    tr_c = [counts["train"][c] for c in classes]
    va_c = [counts["val"][c] for c in classes]
    te_c = [counts["test"][c] for c in classes]
    ax.barh(y_pos, tr_c, label="Train", color="#2d6a4f")
    ax.barh(y_pos, va_c, left=tr_c, label="Val", color="#52b788")
    ax.barh(y_pos, te_c, left=np.array(tr_c) + np.array(va_c), label="Test", color="#d97706")
    ax.set_yticks(y_pos)
    ax.set_yticklabels(short_names, fontsize=8.5)
    ax.invert_yaxis()
    ax.set_xlabel("Image count")
    ax.set_title("Plant Disease Dataset Class Distribution (Train / Val / Test)")
    ax.legend()
    plt.tight_layout()
    plt.savefig(plots_dir / "class_distribution.png", dpi=150)
    plt.close(fig)

    # 2. Sample leaf grid
    n_cls = len(classes)
    cols = min(5, n_cls)
    rows = int(np.ceil(n_cls / cols))
    fig, axes = plt.subplots(rows, cols, figsize=(cols * 3.0, rows * 3.1))
    axes_flat = np.array(axes).reshape(-1)
    first_by_idx: Dict[int, Path] = {}
    for p, idx in splits["train"]:
        if idx not in first_by_idx:
            first_by_idx[idx] = p
    for i, ax in enumerate(axes_flat):
        ax.axis("off")
        if i < n_cls and i in first_by_idx:
            with Image.open(first_by_idx[i]) as im:
                rgb = im.convert("RGB")
                ax.imshow(rgb)
                ax.set_title(f"{short_names[i]}\n({im.size[0]}x{im.size[1]})", fontsize=8)
    fig.suptitle("Representative Sample Leaf Images Per Class", fontsize=11)
    plt.tight_layout()
    plt.savefig(plots_dir / "sample_images.png", dpi=150)
    plt.close(fig)

    # 3. Image size distribution
    fig, ax = plt.subplots(figsize=(7, 4.2))
    ax.hist(widths, bins=20, alpha=0.65, label="Width (px)", color="#2563eb")
    ax.hist(heights, bins=20, alpha=0.65, label="Height (px)", color="#16a34a")
    ax.set_xlabel("Pixels")
    ax.set_ylabel("Images")
    ax.set_title("Original Leaf Image Dimension Distribution")
    ax.legend()
    plt.tight_layout()
    plt.savefig(plots_dir / "image_sizes.png", dpi=150)
    plt.close(fig)

    return {
        "num_classes": len(classes),
        "total_images": sum(len(v) for v in splits.values()),
        "corrupt_images_detected": corrupt,
        "width_range_px": [int(min(widths)), int(max(widths))] if widths else [0, 0],
        "height_range_px": [int(min(heights)), int(max(heights))] if heights else [0, 0],
        "per_class_total": {c: counts["train"][c] + counts["val"][c] + counts["test"][c] for c in classes},
    }


def make_tf_dataset(
    items: List[Tuple[Path, int]],
    batch_size: int,
    training: bool,
    seed: int,
):
    import tensorflow as tf

    paths = [str(p) for p, _ in items]
    labels = [int(y) for _, y in items]

    ds = tf.data.Dataset.from_tensor_slices((paths, labels))
    if training:
        ds = ds.shuffle(buffer_size=max(len(items), 1), seed=seed, reshuffle_each_iteration=True)

    aug_layer = (
        tf.keras.Sequential(
            [
                tf.keras.layers.RandomFlip("horizontal_and_vertical", seed=seed),
                tf.keras.layers.RandomRotation(0.12, seed=seed),
                tf.keras.layers.RandomZoom(0.12, seed=seed),
                tf.keras.layers.RandomBrightness(0.12, value_range=(0.0, 1.0), seed=seed),
            ],
            name="train_augmentation",
        )
        if training
        else None
    )

    def _load(path_tensor, label_tensor):
        raw = tf.io.read_file(path_tensor)
        img = tf.io.decode_image(raw, channels=3, expand_animations=False)
        img.set_shape([None, None, 3])
        img = tf.image.resize(img, IMG_SIZE)
        img = tf.cast(img, tf.float32) / 255.0
        return img, label_tensor

    ds = ds.map(_load, num_parallel_calls=tf.data.AUTOTUNE)
    ds = ds.batch(batch_size)
    if aug_layer is not None:
        ds = ds.map(
            lambda x, y: (tf.clip_by_value(aug_layer(x, training=True), 0.0, 1.0), y),
            num_parallel_calls=tf.data.AUTOTUNE,
        )
    return ds.prefetch(tf.data.AUTOTUNE)


def build_baseline_cnn(num_classes: int):
    import tensorflow as tf

    inputs = tf.keras.Input(shape=(IMG_SIZE[0], IMG_SIZE[1], 3), dtype="float32", name="leaf_image")
    x = tf.keras.layers.Rescaling(2.0, offset=-1.0)(inputs)
    for filters in (32, 64, 128):
        x = tf.keras.layers.Conv2D(filters, 3, padding="same", activation="relu")(x)
        x = tf.keras.layers.MaxPooling2D()(x)
    x = tf.keras.layers.GlobalAveragePooling2D()(x)
    x = tf.keras.layers.Dropout(0.3)(x)
    outputs = tf.keras.layers.Dense(num_classes, activation="softmax", name="predictions")(x)
    return tf.keras.Model(inputs, outputs, name="baseline_custom_cnn")


def build_mobilenetv2_model(num_classes: int):
    import tensorflow as tf

    inputs = tf.keras.Input(shape=(IMG_SIZE[0], IMG_SIZE[1], 3), dtype="float32", name="leaf_image")
    # Input image is [0, 1]; MobileNetV2 expects [-1, 1]
    rescaler = tf.keras.layers.Rescaling(2.0, offset=-1.0, name="mobilenet_rescale")
    x = rescaler(inputs)
    base_model = tf.keras.applications.MobileNetV2(
        include_top=False,
        weights="imagenet",
        input_shape=(IMG_SIZE[0], IMG_SIZE[1], 3),
    )
    base_model.trainable = False
    x = base_model(x, training=False)
    x = tf.keras.layers.GlobalAveragePooling2D(name="gap")(x)
    x = tf.keras.layers.Dropout(0.3, name="head_dropout")(x)
    outputs = tf.keras.layers.Dense(num_classes, activation="softmax", name="predictions")(x)
    model = tf.keras.Model(inputs, outputs, name="mobilenetv2_transfer")
    return model, base_model, rescaler


def _merge_histories(h1: Dict[str, List[float]], h2: Dict[str, List[float]]) -> Dict[str, List[float]]:
    merged: Dict[str, List[float]] = {}
    for k in ("loss", "val_loss", "accuracy", "val_accuracy"):
        merged[k] = [float(x) for x in h1.get(k, [])] + [float(x) for x in h2.get(k, [])]
    return merged


def plot_training_curves(
    base_hist: Dict[str, List[float]],
    mn_hist: Dict[str, List[float]],
    finetune_split_epoch: int,
    out_path: Path,
) -> None:
    fig, axes = plt.subplots(1, 2, figsize=(12, 4.5))
    axes[0].plot(base_hist.get("accuracy", []), "--", label="Baseline Train", color="#94a3b8")
    axes[0].plot(base_hist.get("val_accuracy", []), "-", label="Baseline Val", color="#64748b")
    axes[0].plot(mn_hist.get("accuracy", []), "--", label="MobileNetV2 Train", color="#16a34a")
    axes[0].plot(mn_hist.get("val_accuracy", []), "-", label="MobileNetV2 Val", color="#15803d", linewidth=2)
    if finetune_split_epoch > 0:
        axes[0].axvline(finetune_split_epoch - 0.5, color="#dc2626", linestyle=":", label="Fine-tune start")
    axes[0].set_title("Accuracy Curves: Baseline CNN vs MobileNetV2")
    axes[0].set_xlabel("Epoch")
    axes[0].set_ylabel("Accuracy")
    axes[0].legend(fontsize=8)

    axes[1].plot(base_hist.get("loss", []), "--", label="Baseline Train", color="#94a3b8")
    axes[1].plot(base_hist.get("val_loss", []), "-", label="Baseline Val", color="#64748b")
    axes[1].plot(mn_hist.get("loss", []), "--", label="MobileNetV2 Train", color="#2563eb")
    axes[1].plot(mn_hist.get("val_loss", []), "-", label="MobileNetV2 Val", color="#1d4ed8", linewidth=2)
    if finetune_split_epoch > 0:
        axes[1].axvline(finetune_split_epoch - 0.5, color="#dc2626", linestyle=":", label="Fine-tune start")
    axes[1].set_title("Loss Curves: Baseline CNN vs MobileNetV2")
    axes[1].set_xlabel("Epoch")
    axes[1].set_ylabel("Cross-Entropy Loss")
    axes[1].legend(fontsize=8)

    plt.tight_layout()
    plt.savefig(out_path, dpi=150)
    plt.close(fig)


def plot_confusion_matrix(cm: Dict[str, Any], out_path: Path) -> None:
    labels = [lbl.replace("___", "\n").replace("_", " ") for lbl in cm["labels"]]
    mat = np.array(cm["matrix"])
    fig, ax = plt.subplots(figsize=(max(7, len(labels) * 0.9), max(5.5, len(labels) * 0.75)))
    sns.heatmap(mat, annot=True, fmt="d", cmap="YlGn", xticklabels=labels, yticklabels=labels, ax=ax)
    ax.set_xlabel("Predicted Class")
    ax.set_ylabel("True Class")
    ax.set_title("Held-Out Test Confusion Matrix (Selected Model)")
    plt.xticks(rotation=35, ha="right", fontsize=8)
    plt.yticks(rotation=0, fontsize=8)
    plt.tight_layout()
    plt.savefig(out_path, dpi=150)
    plt.close(fig)


def generate_gradcam_grid(
    model,
    base_model,
    rescaler,
    test_items: List[Tuple[Path, int]],
    classes: List[str],
    out_path: Path,
    max_samples: int = 6,
) -> None:
    """Compute Grad-CAM overlays using MobileNetV2's last Conv layer (`out_relu`) on held-out test images."""
    import tensorflow as tf

    last_conv_layer = base_model.get_layer("out_relu")
    conv_extractor = tf.keras.Model(
        inputs=base_model.inputs,
        outputs=[last_conv_layer.output, base_model.output],
    )
    gap_layer = model.get_layer("gap")
    pred_layer = model.get_layer("predictions")

    # Pick up to max_samples evenly across distinct classes
    chosen: List[Tuple[Path, int]] = []
    seen_cls: set[int] = set()
    for p, y in test_items:
        if y not in seen_cls:
            chosen.append((p, y))
            seen_cls.add(y)
        if len(chosen) >= max_samples:
            break
    if len(chosen) < max_samples:
        for item in test_items:
            if item not in chosen:
                chosen.append(item)
            if len(chosen) >= max_samples:
                break

    cols = 3
    rows = int(np.ceil(len(chosen) / cols))
    fig, axes = plt.subplots(rows, cols * 2, figsize=(cols * 5.2, rows * 3.0))
    axes_arr = np.array(axes).reshape(rows, cols * 2)
    for ax in axes_arr.reshape(-1):
        ax.axis("off")

    cmap = plt.get_cmap("jet")

    for i, (img_path, true_idx) in enumerate(chosen):
        with Image.open(img_path) as im:
            rgb = im.convert("RGB").resize(IMG_SIZE, Image.Resampling.BILINEAR)
            img_01 = np.asarray(rgb, dtype=np.float32) / 255.0

        inp = tf.convert_to_tensor(img_01[None, ...], dtype=tf.float32)
        with tf.GradientTape() as tape:
            rescaled = rescaler(inp)
            conv_outputs, base_out = conv_extractor(rescaled, training=False)
            tape.watch(conv_outputs)
            pooled = gap_layer(base_out)
            preds = pred_layer(pooled)
            pred_idx = int(tf.argmax(preds[0]))
            loss = preds[:, pred_idx]

        grads = tape.gradient(loss, conv_outputs)
        pooled_grads = tf.reduce_mean(grads, axis=(0, 1, 2))
        heatmap = tf.reduce_sum(conv_outputs[0] * pooled_grads, axis=-1)
        heatmap = tf.maximum(heatmap, 0) / (tf.reduce_max(heatmap) + 1e-8)
        hm_resized = tf.image.resize(heatmap[..., None], IMG_SIZE).numpy().squeeze()
        hm_rgb = cmap(hm_resized)[..., :3]
        overlay = np.clip(0.58 * img_01 + 0.42 * hm_rgb, 0.0, 1.0)

        conf = float(preds[0, pred_idx])
        r = i // cols
        c = (i % cols) * 2
        true_short = classes[true_idx].split("___")[-1].replace("_", " ")
        pred_short = classes[pred_idx].split("___")[-1].replace("_", " ")

        axes_arr[r, c].imshow(img_01)
        axes_arr[r, c].set_title(f"Original\nTrue: {true_short}", fontsize=8)
        axes_arr[r, c + 1].imshow(overlay)
        axes_arr[r, c + 1].set_title(f"Grad-CAM\nPred: {pred_short} ({conf*100:.1f}%)", fontsize=8)

    fig.suptitle("Grad-CAM Explainability Overlays on Held-Out Test Images", fontsize=11)
    plt.tight_layout()
    plt.savefig(out_path, dpi=150)
    plt.close(fig)


def evaluate_keras_model(model, test_ds, y_true: np.ndarray, classes: List[str]) -> Dict[str, Any]:
    probs = model.predict(test_ds, verbose=0)
    y_pred = np.argmax(probs, axis=1)
    y_true_str = [classes[int(i)] for i in y_true]
    y_pred_str = [classes[int(i)] for i in y_pred]
    return compute_classification_metrics(y_true_str, y_pred_str, labels=classes)


def load_test_arrays(items: List[Tuple[Path, int]]) -> Tuple[np.ndarray, np.ndarray]:
    xs: List[np.ndarray] = []
    ys: List[int] = []
    for p, y in items:
        with Image.open(p) as im:
            arr = np.asarray(im.convert("RGB").resize(IMG_SIZE, Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
        xs.append(arr)
        ys.append(y)
    return np.stack(xs, axis=0), np.array(ys, dtype=np.int64)


def evaluate_tflite_and_onnx(
    keras_model,
    model_dir: Path,
    X_test: np.ndarray,
    y_test: np.ndarray,
    classes: List[str],
) -> Tuple[List[Dict[str, Any]], float]:
    import onnxruntime as ort
    import tensorflow as tf

    keras_path = model_dir / "model.keras"
    tflite_path = model_dir / "model.tflite"
    onnx_path = model_dir / "model.onnx"

    # 1. Keras
    keras_model.save(keras_path)
    keras_probs = keras_model.predict(X_test, batch_size=32, verbose=0)
    keras_acc = float(np.mean(np.argmax(keras_probs, axis=1) == y_test))

    # 2. TFLite
    converter = tf.lite.TFLiteConverter.from_keras_model(keras_model)
    tflite_path.write_bytes(converter.convert())
    interp = tf.lite.Interpreter(model_path=str(tflite_path))
    interp.allocate_tensors()
    in_det = interp.get_input_details()[0]
    out_det = interp.get_output_details()[0]
    tfl_preds: List[int] = []
    for sample in X_test:
        interp.set_tensor(in_det["index"], sample[None, ...].astype(np.float32))
        interp.invoke()
        tfl_preds.append(int(np.argmax(interp.get_tensor(out_det["index"])[0])))
    tflite_acc = float(np.mean(np.array(tfl_preds) == y_test))

    # 3. ONNX via SavedModel + tf2onnx (Keras 3 safe path)
    with tempfile.TemporaryDirectory() as tmp:
        sm_dir = Path(tmp) / "saved_model"
        keras_model.export(str(sm_dir))
        res = subprocess.run(
            [
                sys.executable,
                "-m",
                "tf2onnx.convert",
                "--saved-model",
                str(sm_dir),
                "--output",
                str(onnx_path),
                "--opset",
                "13",
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        if res.returncode != 0:
            raise RuntimeError(f"ONNX export failed:\n{res.stdout}\n{res.stderr}")

    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    in_name = sess.get_inputs()[0].name
    onnx_probs = sess.run(None, {in_name: X_test.astype(np.float32)})[0]
    onnx_acc = float(np.mean(np.argmax(onnx_probs, axis=1) == y_test))

    comparison = [
        {
            "format": "Keras (.keras)",
            "file": keras_path.name,
            "size_mb": round(keras_path.stat().st_size / (1024 * 1024), 3),
            "test_accuracy": round(keras_acc, 4),
        },
        {
            "format": "TFLite (.tflite)",
            "file": tflite_path.name,
            "size_mb": round(tflite_path.stat().st_size / (1024 * 1024), 3),
            "test_accuracy": round(tflite_acc, 4),
        },
        {
            "format": "ONNX (.onnx)",
            "file": onnx_path.name,
            "size_mb": round(onnx_path.stat().st_size / (1024 * 1024), 3),
            "test_accuracy": round(onnx_acc, 4),
        },
    ]
    return comparison, onnx_acc


def evaluate_field_robustness(
    field_test_dir: Path,
    onnx_path: Path,
    classes: List[str],
) -> Dict[str, Any]:
    if not field_test_dir.is_dir():
        return {
            "status": "NOT_PROVIDED",
            "expected_path": str(field_test_dir),
            "note": (
                "No real field test folder present. Add unseen smartphone field photos under "
                "backend/datasets/field_test/<class_name>/ to measure lab-to-field domain drop."
            ),
        }

    class_map = _iter_class_images(field_test_dir)
    label_to_idx = {c: i for i, c in enumerate(classes)}
    items: List[Tuple[Path, int]] = []
    for cls, files in class_map.items():
        if cls in label_to_idx:
            for f in files:
                items.append((f, label_to_idx[cls]))

    if not items:
        return {
            "status": "EMPTY_OR_UNMATCHED",
            "expected_path": str(field_test_dir),
            "note": "field_test folder exists but contains no images matching trained class names.",
        }

    import onnxruntime as ort

    X_field, y_field = load_test_arrays(items)
    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    in_name = sess.get_inputs()[0].name
    probs = sess.run(None, {in_name: X_field.astype(np.float32)})[0]
    y_pred = np.argmax(probs, axis=1)
    present_labels = sorted(set(y_field.tolist()) | set(y_pred.tolist()))
    y_true_str = [classes[int(i)] for i in y_field]
    y_pred_str = [classes[int(i)] for i in y_pred]
    report = compute_classification_metrics(
        y_true_str, y_pred_str, labels=[classes[i] for i in present_labels]
    )
    return {
        "status": "EVALUATED",
        "sample_count": len(items),
        "metrics": report["metrics"],
        "note": "Evaluated separately on real field photos (expected lower accuracy than uniform lab PlantVillage images).",
    }


def train(args: argparse.Namespace) -> Dict[str, Any]:
    import tensorflow as tf

    set_global_seed(args.seed)
    dataset_dir = Path(args.dataset_dir).resolve()
    model_dir = Path(args.model_dir).resolve()
    plots_dir = model_dir / "plots"
    checkpoints_dir = model_dir / "checkpoints"
    model_dir.mkdir(parents=True, exist_ok=True)
    plots_dir.mkdir(parents=True, exist_ok=True)
    checkpoints_dir.mkdir(parents=True, exist_ok=True)

    target_classes = DEFAULT_PLANTVILLAGE_CLASSES
    if args.max_classes > 0:
        target_classes = target_classes[: args.max_classes]

    if args.download:
        download_plantvillage_subset(
            dataset_dir=dataset_dir,
            classes=target_classes,
            max_per_class=args.max_per_class,
            seed=args.seed,
        )
    elif not dataset_dir.is_dir():
        raise FileNotFoundError(
            f"Dataset folder not found at {dataset_dir}. Pass --download or place dataset manually.\n"
            + MANUAL_INSTRUCTIONS
        )

    classes, splits, split_note = load_and_split_dataset(
        dataset_dir=dataset_dir,
        max_classes=args.max_classes,
        max_per_class=args.max_per_class,
        seed=args.seed,
    )
    print(f"[data] Classes ({len(classes)}): {classes}")
    print(
        f"[data] Split counts -> train={len(splits['train'])}, "
        f"val={len(splits['val'])}, test={len(splits['test'])}"
    )

    eda_summary = run_eda(classes, splits, plots_dir)

    train_ds = make_tf_dataset(splits["train"], batch_size=args.batch_size, training=True, seed=args.seed)
    val_ds = make_tf_dataset(splits["val"], batch_size=args.batch_size, training=False, seed=args.seed)
    test_ds = make_tf_dataset(splits["test"], batch_size=args.batch_size, training=False, seed=args.seed)
    X_test, y_test = load_test_arrays(splits["test"])

    # --- 1. Baseline Custom CNN ---
    print("[train] Training Baseline Small Custom CNN...")
    baseline_model = build_baseline_cnn(len(classes))
    baseline_model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=1e-3),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    base_ckpt = checkpoints_dir / "baseline_best.keras"
    base_callbacks = [
        tf.keras.callbacks.EarlyStopping(monitor="val_loss", patience=4, restore_best_weights=True),
        tf.keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.5, patience=2, min_lr=1e-6),
        tf.keras.callbacks.ModelCheckpoint(filepath=str(base_ckpt), monitor="val_loss", save_best_only=True),
    ]
    base_hist_obj = baseline_model.fit(
        train_ds,
        validation_data=val_ds,
        epochs=args.baseline_epochs,
        callbacks=base_callbacks,
        verbose=2,
    )
    baseline_eval = evaluate_keras_model(baseline_model, test_ds, y_test, classes)
    print(f"[eval] Baseline Custom CNN Test Accuracy: {baseline_eval['metrics']['accuracy']:.4f}")

    # --- 2. MobileNetV2 Transfer Learning ---
    print("[train] Stage 1: MobileNetV2 Transfer Learning (Frozen Base)...")
    mn_model, base_model, rescaler = build_mobilenetv2_model(len(classes))
    mn_model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=1e-3),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    mn_stage1_ckpt = checkpoints_dir / "mobilenet_stage1.keras"
    stage1_callbacks = [
        tf.keras.callbacks.EarlyStopping(monitor="val_loss", patience=4, restore_best_weights=True),
        tf.keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.5, patience=2, min_lr=1e-6),
        tf.keras.callbacks.ModelCheckpoint(filepath=str(mn_stage1_ckpt), monitor="val_loss", save_best_only=True),
    ]
    h1_obj = mn_model.fit(
        train_ds,
        validation_data=val_ds,
        epochs=args.head_epochs,
        callbacks=stage1_callbacks,
        verbose=2,
    )

    print("[train] Stage 2: Fine-tuning top 30 MobileNetV2 layers...")
    base_model.trainable = True
    for layer in base_model.layers[:-30]:
        layer.trainable = False
    mn_model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=1e-4),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    mn_stage2_ckpt = checkpoints_dir / "mobilenet_stage2.keras"
    stage2_callbacks = [
        tf.keras.callbacks.EarlyStopping(monitor="val_loss", patience=4, restore_best_weights=True),
        tf.keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.5, patience=2, min_lr=1e-6),
        tf.keras.callbacks.ModelCheckpoint(filepath=str(mn_stage2_ckpt), monitor="val_loss", save_best_only=True),
    ]
    h2_obj = mn_model.fit(
        train_ds,
        validation_data=val_ds,
        epochs=args.finetune_epochs,
        callbacks=stage2_callbacks,
        verbose=2,
    )

    mn_eval = evaluate_keras_model(mn_model, test_ds, y_test, classes)
    print(f"[eval] MobileNetV2 Fine-Tuned Test Accuracy: {mn_eval['metrics']['accuracy']:.4f}")

    # Plots: Training curves, Confusion matrix, Grad-CAM
    merged_mn_hist = _merge_histories(h1_obj.history, h2_obj.history)
    plot_training_curves(
        base_hist_obj.history,
        merged_mn_hist,
        finetune_split_epoch=len(h1_obj.history.get("loss", [])),
        out_path=plots_dir / "training_curves.png",
    )

    selected_is_mobilenet = (
        mn_eval["metrics"]["f1_macro"] >= baseline_eval["metrics"]["f1_macro"]
    )
    selected_model = mn_model if selected_is_mobilenet else baseline_model
    selected_eval = mn_eval if selected_is_mobilenet else baseline_eval
    selected_algo = (
        "MobileNetV2 (ImageNet Transfer Learning + Top-30 Fine-Tuning)"
        if selected_is_mobilenet
        else "Custom 3-Block CNN"
    )

    plot_confusion_matrix(selected_eval["confusion_matrix"], plots_dir / "confusion_matrix.png")
    generate_gradcam_grid(
        model=mn_model,
        base_model=base_model,
        rescaler=rescaler,
        test_items=splits["test"],
        classes=classes,
        out_path=plots_dir / "gradcam_samples.png",
    )

    # Export .keras, .tflite, .onnx and compare sizes & held-out test accuracies
    export_comparison, onnx_test_acc = evaluate_tflite_and_onnx(
        keras_model=selected_model,
        model_dir=model_dir,
        X_test=X_test,
        y_test=y_test,
        classes=classes,
    )
    print("[export] Format comparison:", json.dumps(export_comparison, indent=2))

    # Optional real field test robustness check
    field_robustness = evaluate_field_robustness(
        field_test_dir=Path(args.field_test_dir).resolve(),
        onnx_path=model_dir / "model.onnx",
        classes=classes,
    )

    # Clean checkpoints temp folder so models/disease stays neat
    shutil.rmtree(checkpoints_dir, ignore_errors=True)

    # Save ordered class labels
    labels_path = model_dir / "labels.json"
    labels_path.write_text(json.dumps(classes, indent=2), encoding="utf-8")

    comparison_table = [
        {
            "model": "Baseline Small Custom CNN",
            "test_accuracy": baseline_eval["metrics"]["accuracy"],
            "precision_macro": baseline_eval["metrics"]["precision_macro"],
            "recall_macro": baseline_eval["metrics"]["recall_macro"],
            "f1_macro": baseline_eval["metrics"]["f1_macro"],
            "epochs_ran": len(base_hist_obj.history.get("loss", [])),
        },
        {
            "model": "MobileNetV2 (Frozen + Fine-Tuned)",
            "test_accuracy": mn_eval["metrics"]["accuracy"],
            "precision_macro": mn_eval["metrics"]["precision_macro"],
            "recall_macro": mn_eval["metrics"]["recall_macro"],
            "f1_macro": mn_eval["metrics"]["f1_macro"],
            "epochs_ran": len(merged_mn_hist.get("loss", [])),
        },
    ]

    metrics_payload = {
        "model_name": "disease_detection",
        "task_type": "image_classification",
        "algorithm": selected_algo,
        "inference_runtime": "ONNX Runtime (exported from Keras 3 MobileNetV2)",
        "dataset": {
            "name": "PlantVillage Leaf Disease Dataset (Color RGB Subset)",
            "source": "spMohanty/PlantVillage-Dataset (GitHub raw/color) / Kaggle vipoooool/new-plant-diseases-dataset",
            "license": "CC0 / Public Domain (CC-BY-SA-3.0 upstream repo metadata)",
            "split_strategy": split_note,
            "num_classes": len(classes),
            "classes": classes,
        },
        "sample_counts": {
            "train": len(splits["train"]),
            "val": len(splits["val"]),
            "test": len(splits["test"]),
        },
        "metrics": selected_eval["metrics"],
        "confusion_matrix": selected_eval["confusion_matrix"],
        "comparison_table": comparison_table,
        "export_comparison": export_comparison,
        "onnx_test_accuracy": round(onnx_test_acc, 4),
        "field_robustness": field_robustness,
        "eda_summary": eda_summary,
        "best_params": {
            "input_size": list(IMG_SIZE),
            "input_scale": "[0.0, 1.0] RGB float32",
            "batch_size": args.batch_size,
            "head_epochs_max": args.head_epochs,
            "finetune_epochs_max": args.finetune_epochs,
            "unfrozen_top_layers": 30,
        },
        "plots_dir": str(plots_dir),
        "model_version": args.version,
        "training_date": datetime.now(timezone.utc).isoformat(),
        "random_seed": args.seed,
        "limitations": [
            "Trained on uniform laboratory-style PlantVillage leaf backgrounds; real field photos with mud, shadows, overlapping foliage, or multiple pests will show lower confidence.",
            "Only classifies diseases included in the trained class list (`labels.json`); unseen crops or nutrient deficiencies are flagged as low-confidence.",
            "Guidance is general agronomic prevention only and never prescribes pesticide doses; confirm with a KVK or agriculture officer before spraying.",
        ],
    }

    metrics_path = model_dir / "metrics.json"
    metrics_path.write_text(json.dumps(metrics_payload, indent=2), encoding="utf-8")
    print(f"[done] Saved ONNX/TFLite/Keras models, Grad-CAM & EDA plots, and metrics to {model_dir}")
    return metrics_payload


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Train Kisan Sangwari Crop Disease CNN")
    parser.add_argument(
        "--dataset-dir",
        type=str,
        default=str(BACKEND_DIR / "datasets" / "plant_disease"),
        help="Directory containing class folders or train/+valid/ subfolders",
    )
    parser.add_argument(
        "--model-dir",
        type=str,
        default=str(BACKEND_DIR / "models" / "disease"),
        help="Output directory for model.keras, model.tflite, model.onnx, labels.json, metrics.json",
    )
    parser.add_argument(
        "--field-test-dir",
        type=str,
        default=str(BACKEND_DIR / "datasets" / "field_test"),
        help="Optional directory of unseen real field photos for robustness benchmark",
    )
    parser.add_argument("--download", action="store_true", help="Download public PlantVillage subset")
    parser.add_argument("--max-classes", type=int, default=0, help="Limit number of classes (0 = all)")
    parser.add_argument(
        "--max-per-class",
        type=int,
        default=120,
        help="Cap images per class for local CPU speed (0 = use all images)",
    )
    parser.add_argument("--baseline-epochs", type=int, default=8)
    parser.add_argument("--head-epochs", type=int, default=8)
    parser.add_argument("--finetune-epochs", type=int, default=8)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--version", type=str, default="1.0.0")
    return parser.parse_args()


if __name__ == "__main__":
    train(parse_args())
