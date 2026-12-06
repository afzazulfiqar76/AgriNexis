from abc import ABC, abstractmethod
from dataclasses import dataclass
from decimal import Decimal
import json
import logging
from functools import lru_cache
from pathlib import Path
from typing import BinaryIO

from django.conf import settings
from django.utils.module_loading import import_string
from PIL import Image, UnidentifiedImageError

LOGGER = logging.getLogger(__name__)
MODEL_CLASS_COUNT = 17
MODEL_INPUT_SIZE = (256, 256)
SUPPORTED_PLANT_NAME = 'Tomato'


class ModelNotConfiguredError(Exception):
    """Raised when no plant-disease inference adapter has been configured."""


class ModelInferenceError(Exception):
    """Raised when a configured model cannot safely produce a prediction."""


class InvalidPlantImageError(Exception):
    """Raised when an image cannot be decoded for inference."""


class UnsupportedModelClassError(ModelInferenceError):
    """Raised when the model predicts a class outside the requested crop."""


@dataclass(frozen=True)
class InferenceResult:
    disease_name: str
    confidence_score: Decimal


class PlantDiseaseInferenceService(ABC):
    """Interface implemented by a trained plant-disease model adapter."""

    @abstractmethod
    def predict(self, image: BinaryIO, plant_name: str) -> InferenceResult:
        """Return a disease label and confidence percentage from 0 to 100."""


def get_inference_service() -> PlantDiseaseInferenceService:
    service_path = getattr(settings, 'AI_DOCTOR_INFERENCE_SERVICE', None)
    if not service_path:
        raise ModelNotConfiguredError

    try:
        service_class = import_string(service_path)
        service = service_class()
    except Exception as exc:
        LOGGER.exception('Could not load the configured AI Doctor inference service.')
        raise ModelNotConfiguredError from exc
    if not isinstance(service, PlantDiseaseInferenceService):
        raise ModelNotConfiguredError(
            'AI_DOCTOR_INFERENCE_SERVICE must implement '
            'PlantDiseaseInferenceService.'
        )
    return service


def predict_plant_disease(image: BinaryIO, plant_name: str) -> InferenceResult:
    return get_inference_service().predict(image, plant_name)


def _resolve_artifact_path(setting_name: str, default_relative_path: str) -> Path:
    configured_path = getattr(settings, setting_name, None) or default_relative_path
    path = Path(configured_path).expanduser()
    if path.is_absolute():
        return path.resolve()

    base_dir = Path(settings.BASE_DIR).resolve()
    resolved_path = (base_dir / path).resolve()
    if not resolved_path.is_relative_to(base_dir):
        raise ModelNotConfiguredError(
            f'{setting_name} must resolve within BASE_DIR when configured relatively.'
        )
    return resolved_path


def _load_labels(labels_path: Path) -> tuple[str, ...]:
    try:
        with labels_path.open(encoding='utf-8') as labels_file:
            labels = json.load(labels_file)
    except (OSError, json.JSONDecodeError) as exc:
        raise ModelNotConfiguredError('The AI Doctor labels file is unavailable or invalid.') from exc

    expected_indexes = {str(index) for index in range(MODEL_CLASS_COUNT)}
    if not isinstance(labels, dict) or set(labels) != expected_indexes:
        raise ModelNotConfiguredError(
            f'The AI Doctor labels file must contain exactly {MODEL_CLASS_COUNT} indexed classes.'
        )

    ordered_labels = tuple(labels[str(index)] for index in range(MODEL_CLASS_COUNT))
    if any(not isinstance(label, str) or not label.strip() for label in ordered_labels):
        raise ModelNotConfiguredError('Every AI Doctor class label must be a non-empty string.')
    if len(set(ordered_labels)) != MODEL_CLASS_COUNT:
        raise ModelNotConfiguredError('AI Doctor class labels must be unique.')
    return ordered_labels


@lru_cache(maxsize=1)
def _load_model_and_labels():
    model_path = _resolve_artifact_path(
        'AI_DOCTOR_MODEL_PATH',
        'media/ai-doctor/models/plant_disease_model_v2.keras',
    )
    labels_path = _resolve_artifact_path(
        'AI_DOCTOR_LABELS_PATH',
        'media/ai-doctor/models/class_labels.json',
    )

    if not model_path.is_file():
        raise ModelNotConfiguredError('The configured AI Doctor model file does not exist.')

    labels = _load_labels(labels_path)
    try:
        import tensorflow as tf

        model = tf.keras.models.load_model(str(model_path), compile=False)
    except Exception as exc:
        LOGGER.exception('Could not load the configured AI Doctor TensorFlow model.')
        raise ModelNotConfiguredError('The configured AI Doctor model could not be loaded.') from exc

    output_shape = model.output_shape
    if (
        not isinstance(output_shape, tuple)
        or len(output_shape) != 2
        or output_shape[-1] != MODEL_CLASS_COUNT
    ):
        raise ModelNotConfiguredError(
            f'The AI Doctor model must output exactly {MODEL_CLASS_COUNT} classes.'
        )
    return model, labels


def _user_friendly_disease_name(class_label: str) -> str:
    crop_name, separator, disease_name = class_label.partition('___')
    if not separator or crop_name.casefold() != SUPPORTED_PLANT_NAME.casefold():
        raise UnsupportedModelClassError(
            'The configured model returned a class outside the supported Tomato classes.'
        )
    return ' '.join(disease_name.replace('_', ' ').split()).title()


class TensorFlowPlantDiseaseService(PlantDiseaseInferenceService):
    """Lazy TensorFlow adapter for the configured 17-class Tomato model."""

    def predict(self, image: BinaryIO, plant_name: str) -> InferenceResult:
        if plant_name.strip().casefold() != SUPPORTED_PLANT_NAME.casefold():
            raise ValueError('This AI Doctor model supports Tomato only.')

        try:
            import numpy as np
        except ImportError as exc:
            raise ModelNotConfiguredError(
                'TensorFlow and NumPy must be installed for AI Doctor inference.'
            ) from exc

        try:
            image.seek(0)
            with Image.open(image) as uploaded_image:
                rgb_image = uploaded_image.convert('RGB')
                resized_image = rgb_image.resize(
                    MODEL_INPUT_SIZE,
                    Image.Resampling.BILINEAR,
                )
                batch = np.expand_dims(
                    np.asarray(resized_image, dtype=np.float32) / np.float32(255.0),
                    axis=0,
                )
        except (
            Image.DecompressionBombError,
            OSError,
            UnidentifiedImageError,
            ValueError,
        ) as exc:
            raise InvalidPlantImageError('The uploaded image could not be decoded.') from exc
        finally:
            image.seek(0)

        model, labels = _load_model_and_labels()
        try:
            probabilities = np.asarray(model.predict(batch, verbose=0))
        except Exception as exc:
            LOGGER.exception('AI Doctor TensorFlow inference failed.')
            raise ModelInferenceError('The AI Doctor model could not complete inference.') from exc

        if probabilities.shape != (1, MODEL_CLASS_COUNT):
            raise ModelInferenceError(
                f'The AI Doctor model must return {MODEL_CLASS_COUNT} probabilities.'
            )
        scores = probabilities[0]
        if (
            not np.isfinite(scores).all()
            or (scores < 0).any()
            or (scores > 1).any()
            or not np.isclose(scores.sum(), 1.0, atol=1e-3)
        ):
            raise ModelInferenceError('The AI Doctor model returned invalid probabilities.')

        predicted_index = int(np.argmax(scores))
        model_label = labels[predicted_index]
        disease_name = _user_friendly_disease_name(model_label)
        confidence_score = Decimal(str(float(scores[predicted_index]) * 100)).quantize(
            Decimal('0.01')
        )
        return InferenceResult(
            disease_name=disease_name,
            confidence_score=confidence_score,
        )
