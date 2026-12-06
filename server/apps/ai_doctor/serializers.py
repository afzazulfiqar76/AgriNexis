from pathlib import Path

from PIL import Image, UnidentifiedImageError
from rest_framework import serializers

from apps.ai_doctor.inference import SUPPORTED_PLANT_NAME
from apps.ai_doctor.models import DiseaseInformation, PredictionHistory

MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024
ALLOWED_IMAGE_EXTENSIONS = {'.jpg', '.jpeg', '.png'}
ALLOWED_IMAGE_FORMATS = {'JPEG', 'PNG'}


class DiseaseInformationSerializer(serializers.ModelSerializer):
    class Meta:
        model = DiseaseInformation
        fields = (
            'id',
            'disease_name',
            'scientific_or_alternative_name',
            'description',
            'symptoms',
            'treatment',
            'prevention',
            'supported_plant',
        )


class PredictionHistorySerializer(serializers.ModelSerializer):
    image = serializers.ImageField(read_only=True, use_url=False)
    disease_information = DiseaseInformationSerializer(read_only=True)

    class Meta:
        model = PredictionHistory
        fields = (
            'id',
            'image',
            'selected_plant_name',
            'predicted_disease',
            'disease_information',
            'confidence_score',
            'status',
            'created_at',
        )
        read_only_fields = fields


class PredictionRequestSerializer(serializers.Serializer):
    image = serializers.FileField()
    selected_plant_name = serializers.CharField(max_length=120, trim_whitespace=True)

    def validate_selected_plant_name(self, value):
        if not value:
            raise serializers.ValidationError('Select a plant name.')
        if value.casefold() != SUPPORTED_PLANT_NAME.casefold():
            raise serializers.ValidationError(
                f'This AI Doctor model currently supports {SUPPORTED_PLANT_NAME} only.'
            )
        return SUPPORTED_PLANT_NAME

    def validate_image(self, value):
        if value.size > MAX_IMAGE_SIZE_BYTES:
            raise serializers.ValidationError('Image must not exceed 10 MB.')

        extension = Path(value.name).suffix.lower()
        if extension not in ALLOWED_IMAGE_EXTENSIONS:
            raise serializers.ValidationError(
                'Upload a JPG, JPEG, or PNG image.'
            )

        try:
            with Image.open(value) as uploaded_image:
                image_format = uploaded_image.format
                uploaded_image.verify()
        except (
            Image.DecompressionBombError,
            OSError,
            UnidentifiedImageError,
            ValueError,
        ) as exc:
            raise serializers.ValidationError('Upload a valid image file.') from exc
        finally:
            value.seek(0)

        if image_format not in ALLOWED_IMAGE_FORMATS:
            raise serializers.ValidationError(
                'Upload a JPG, JPEG, or PNG image.'
            )
        return value


class InferenceResultSerializer(serializers.Serializer):
    disease_name = serializers.CharField(max_length=150, trim_whitespace=True)
    confidence_score = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=0,
        max_value=100,
    )
