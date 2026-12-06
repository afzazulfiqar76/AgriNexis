import uuid
from pathlib import Path

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


def prediction_image_upload_to(instance, filename):
    extension = Path(filename).suffix.lower()
    return (
        f'ai_doctor/predictions/{instance.user_id}/'
        f'{uuid.uuid4().hex}{extension}'
    )


class DiseaseInformation(models.Model):
    disease_name = models.CharField(max_length=150)
    scientific_or_alternative_name = models.CharField(max_length=255, blank=True)
    description = models.TextField()
    symptoms = models.TextField()
    treatment = models.TextField()
    prevention = models.TextField()
    supported_plant = models.CharField(max_length=120)

    class Meta:
        ordering = ['supported_plant', 'disease_name']
        verbose_name = 'disease information'
        verbose_name_plural = 'disease information'

    def __str__(self):
        return f'{self.disease_name} ({self.supported_plant})'


class PredictionHistory(models.Model):
    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        COMPLETED = 'COMPLETED', 'Completed'
        FAILED = 'FAILED', 'Failed'

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='plant_predictions',
    )
    image = models.ImageField(upload_to=prediction_image_upload_to)
    selected_plant_name = models.CharField(max_length=120)
    predicted_disease = models.CharField(max_length=150, blank=True)
    disease_information = models.ForeignKey(
        DiseaseInformation,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='predictions',
    )
    confidence_score = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    status = models.CharField(
        max_length=12,
        choices=Status.choices,
        default=Status.PENDING,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.selected_plant_name} prediction for {self.user}'
