from io import BytesIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, override_settings
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from apps.ai_doctor.inference import (
    ModelInferenceError,
    ModelNotConfiguredError,
    TensorFlowPlantDiseaseService,
    UnsupportedModelClassError,
    _load_labels,
)
from apps.ai_doctor.models import DiseaseInformation, PredictionHistory
from apps.ai_doctor.serializers import MAX_IMAGE_SIZE_BYTES


def make_png():
    image = Image.new('RGB', (8, 8), color='green')
    stream = BytesIO()
    image.save(stream, format='PNG')
    return stream.getvalue()


def make_jpeg():
    image = Image.new('RGB', (8, 8), color='green')
    stream = BytesIO()
    image.save(stream, format='JPEG')
    return stream.getvalue()


def make_gif():
    image = Image.new('RGB', (8, 8), color='green')
    stream = BytesIO()
    image.save(stream, format='GIF')
    return stream.getvalue()


class AiDoctorApiTests(APITestCase):
    def setUp(self):
        user_model = get_user_model()
        self.user = user_model.objects.create_user(
            email='farmer@example.com',
            password='SecurePass123!',
            full_name='Test Farmer',
        )
        self.other_user = user_model.objects.create_user(
            email='other@example.com',
            password='SecurePass123!',
            full_name='Other Farmer',
        )

    def authenticate_as(self, user=None):
        token = RefreshToken.for_user(user or self.user).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def make_upload(self, name='tomato.png', content=None):
        content_type = (
            'image/jpeg'
            if name.lower().endswith(('.jpg', '.jpeg'))
            else 'image/png'
        )
        return SimpleUploadedFile(
            name,
            content if content is not None else make_png(),
            content_type=content_type,
        )

    def test_prediction_requires_jwt_authentication(self):
        response = self.client.post(
            '/api/ai-doctor/predict/',
            {'image': self.make_upload(), 'selected_plant_name': 'Tomato'},
            format='multipart',
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_prediction_rejects_plants_not_supported_by_model(self):
        self.authenticate_as()

        response = self.client.post(
            '/api/ai-doctor/predict/',
            {'image': self.make_upload(), 'selected_plant_name': 'Roses'},
            format='multipart',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('Tomato only', str(response.data['selected_plant_name']))
        self.assertEqual(PredictionHistory.objects.count(), 0)

    @override_settings(AI_DOCTOR_INFERENCE_SERVICE=None)
    @patch(
        'apps.ai_doctor.views.predict_plant_disease',
        side_effect=ModelInferenceError,
    )
    def test_inference_failure_returns_safe_service_unavailable_response(
        self,
        _predict_plant_disease,
    ):
        self.authenticate_as()

        response = self.client.post(
            '/api/ai-doctor/predict/',
            {'image': self.make_upload(), 'selected_plant_name': 'Tomato'},
            format='multipart',
        )

        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertEqual(response.data['error_code'], 'MODEL_INFERENCE_FAILED')
        self.assertEqual(PredictionHistory.objects.count(), 0)

    @override_settings(AI_DOCTOR_INFERENCE_SERVICE=None)
    def test_valid_jwt_upload_returns_model_not_configured_without_history(self):
        self.authenticate_as()

        response = self.client.post(
            '/api/ai-doctor/predict/',
            {'image': self.make_upload(), 'selected_plant_name': 'Tomato'},
            format='multipart',
        )

        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertEqual(response.data['error_code'], 'MODEL_NOT_CONFIGURED')
        self.assertEqual(PredictionHistory.objects.count(), 0)

    @override_settings(AI_DOCTOR_INFERENCE_SERVICE=None)
    def test_jpeg_upload_is_accepted_by_validation(self):
        self.authenticate_as()

        response = self.client.post(
            '/api/ai-doctor/predict/',
            {
                'image': self.make_upload(name='tomato.jpeg', content=make_jpeg()),
                'selected_plant_name': 'Tomato',
            },
            format='multipart',
        )

        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertEqual(response.data['error_code'], 'MODEL_NOT_CONFIGURED')

    def test_prediction_rejects_non_image_content(self):
        self.authenticate_as()

        response = self.client.post(
            '/api/ai-doctor/predict/',
            {
                'image': self.make_upload(content=b'not an image'),
                'selected_plant_name': 'Tomato',
            },
            format='multipart',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('valid image', str(response.data['image']))

    def test_prediction_rejects_unsupported_actual_image_format(self):
        self.authenticate_as()

        response = self.client.post(
            '/api/ai-doctor/predict/',
            {
                'image': self.make_upload(name='tomato.png', content=make_gif()),
                'selected_plant_name': 'Tomato',
            },
            format='multipart',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('JPG, JPEG, or PNG', str(response.data['image']))

    def test_prediction_rejects_unsupported_extension(self):
        self.authenticate_as()

        response = self.client.post(
            '/api/ai-doctor/predict/',
            {'image': self.make_upload(name='tomato.gif'), 'selected_plant_name': 'Tomato'},
            format='multipart',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('JPG, JPEG, or PNG', str(response.data['image']))

    def test_prediction_rejects_images_over_10_mb(self):
        self.authenticate_as()
        png = make_png()
        oversized_png = png + b'0' * (MAX_IMAGE_SIZE_BYTES + 1 - len(png))

        response = self.client.post(
            '/api/ai-doctor/predict/',
            {
                'image': self.make_upload(content=oversized_png),
                'selected_plant_name': 'Tomato',
            },
            format='multipart',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('10 MB', str(response.data['image']))

    def test_history_is_limited_to_authenticated_users_records(self):
        disease = DiseaseInformation.objects.create(
            disease_name='Example disease',
            scientific_or_alternative_name='',
            description='Description',
            symptoms='Symptoms',
            treatment='Treatment',
            prevention='Prevention',
            supported_plant='Tomato',
        )
        own_prediction = PredictionHistory.objects.create(
            user=self.user,
            image='ai_doctor/predictions/own.png',
            selected_plant_name='Tomato',
            predicted_disease=disease.disease_name,
            disease_information=disease,
            confidence_score='87.50',
            status=PredictionHistory.Status.COMPLETED,
        )
        other_prediction = PredictionHistory.objects.create(
            user=self.other_user,
            image='ai_doctor/predictions/other.png',
            selected_plant_name='Tomato',
            predicted_disease=disease.disease_name,
            disease_information=disease,
            confidence_score='90.00',
            status=PredictionHistory.Status.COMPLETED,
        )
        unauthenticated_response = self.client.get('/api/ai-doctor/history/')
        self.assertEqual(
            unauthenticated_response.status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.authenticate_as()

        list_response = self.client.get('/api/ai-doctor/history/')
        detail_response = self.client.get(
            f'/api/ai-doctor/history/{own_prediction.pk}/'
        )
        other_detail_response = self.client.get(
            f'/api/ai-doctor/history/{other_prediction.pk}/'
        )

        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual([row['id'] for row in list_response.data], [own_prediction.pk])
        self.assertEqual(detail_response.status_code, status.HTTP_200_OK)
        self.assertEqual(other_detail_response.status_code, status.HTTP_404_NOT_FOUND)

    def test_disease_information_list_requires_authentication(self):
        response = self.client.get('/api/ai-doctor/diseases/')

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_disease_information_list_returns_database_records(self):
        disease = DiseaseInformation.objects.create(
            disease_name='Example disease',
            scientific_or_alternative_name='',
            description='Description',
            symptoms='Symptoms',
            treatment='Treatment',
            prevention='Prevention',
            supported_plant='Tomato',
        )
        self.authenticate_as()

        response = self.client.get('/api/ai-doctor/diseases/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data[0]['id'], disease.pk)


class TensorFlowPlantDiseaseServiceTests(SimpleTestCase):
    def get_labels(self):
        labels = [f'Other___Class_{index}' for index in range(17)]
        labels[7] = 'Tomato___Bacterial_spot'
        labels[8] = 'Tomato___Early_blight'
        labels[16] = 'Tomato___healthy'
        return tuple(labels)

    def make_model(self, predicted_index, confidence):
        import numpy as np

        class FakeModel:
            output_shape = (None, 17)

            def predict(self, batch, verbose=0):
                self.batch = batch
                probabilities = np.zeros((1, 17), dtype=np.float32)
                probabilities[0, predicted_index] = confidence
                probabilities[0, 7 if predicted_index != 7 else 8] = (
                    1 - confidence
                )
                return probabilities

        return FakeModel()

    def test_loads_exactly_seventeen_indexed_labels(self):
        labels = {str(index): f'Tomato___Class_{index}' for index in range(17)}
        with TemporaryDirectory() as directory:
            path = Path(directory) / 'labels.json'
            path.write_text(json.dumps(labels), encoding='utf-8')

            self.assertEqual(len(_load_labels(path)), 17)

            del labels['16']
            path.write_text(json.dumps(labels), encoding='utf-8')
            with self.assertRaises(ModelNotConfiguredError):
                _load_labels(path)

    @patch('apps.ai_doctor.inference._load_model_and_labels')
    def test_preprocesses_and_maps_tomato_class(self, load_model_and_labels):
        model = self.make_model(predicted_index=8, confidence=0.875)
        load_model_and_labels.return_value = (model, self.get_labels())
        image = BytesIO(make_png())

        result = TensorFlowPlantDiseaseService().predict(image, 'Tomato')

        self.assertEqual(result.disease_name, 'Early Blight')
        self.assertEqual(str(result.confidence_score), '87.50')
        self.assertEqual(model.batch.shape, (1, 256, 256, 3))
        self.assertEqual(str(model.batch.dtype), 'float32')
        self.assertGreaterEqual(float(model.batch.min()), 0)
        self.assertLessEqual(float(model.batch.max()), 1)

    @patch('apps.ai_doctor.inference._load_model_and_labels')
    def test_does_not_return_non_tomato_model_classes(self, load_model_and_labels):
        load_model_and_labels.return_value = (
            self.make_model(predicted_index=0, confidence=0.9),
            self.get_labels(),
        )

        with self.assertRaises(UnsupportedModelClassError):
            TensorFlowPlantDiseaseService().predict(BytesIO(make_png()), 'Tomato')

    @patch('apps.ai_doctor.inference._load_model_and_labels')
    def test_rejects_model_output_with_wrong_class_count(self, load_model_and_labels):
        class InvalidOutputModel:
            def predict(self, batch, verbose=0):
                import numpy as np

                return np.zeros((1, 16), dtype=np.float32)

        load_model_and_labels.return_value = (
            InvalidOutputModel(),
            self.get_labels(),
        )

        with self.assertRaises(ModelInferenceError):
            TensorFlowPlantDiseaseService().predict(BytesIO(make_png()), 'Tomato')
