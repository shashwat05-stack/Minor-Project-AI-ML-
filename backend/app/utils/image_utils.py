"""Image validation and preprocessing utilities for leaf disease inference."""

import io
from typing import Tuple

import numpy as np
from PIL import Image, UnidentifiedImageError


ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB


def preprocess_leaf_image(
    raw_bytes: bytes,
    target_size: Tuple[int, int] = (224, 224),
    layout: str = "NHWC",
) -> np.ndarray:
    """Decode uploaded image bytes, validate, resize to 224x224, and scale to [0, 1] float32.

    Supports both NHWC (Keras/TFLite/tf2onnx default) and NCHW layouts.
    """
    if not raw_bytes:
        raise ValueError("Uploaded image file is empty.")
    if len(raw_bytes) > MAX_IMAGE_BYTES:
        raise ValueError("Uploaded image exceeds the 5 MB size limit.")

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            rgb = img.convert("RGB").resize(target_size, Image.Resampling.BILINEAR)
    except (UnidentifiedImageError, OSError) as exc:
        raise ValueError("Invalid or corrupted image file. Upload a valid JPG, PNG, or WebP image.") from exc

    arr = np.asarray(rgb, dtype=np.float32) / 255.0
    if layout.upper() == "NCHW":
        tensor = np.transpose(arr, (2, 0, 1))[None, ...]
    else:
        tensor = arr[None, ...]
    return np.ascontiguousarray(tensor, dtype=np.float32)
