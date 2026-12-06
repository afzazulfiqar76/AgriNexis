from rest_framework import generics, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.ai_doctor.inference import (
    InvalidPlantImageError,
    ModelInferenceError,
    ModelNotConfiguredError,
    predict_plant_disease,
)
from apps.ai_doctor.models import DiseaseInformation, PredictionHistory
from apps.ai_doctor.serializers import (
    DiseaseInformationSerializer,
    InferenceResultSerializer,
    PredictionHistorySerializer,
    PredictionRequestSerializer,
)


class PredictView(APIView):
    permission_classes = (IsAuthenticated,)
    parser_classes = (MultiPartParser, FormParser)

    def post(self, request):
        request_serializer = PredictionRequestSerializer(data=request.data)
        request_serializer.is_valid(raise_exception=True)
        image = request_serializer.validated_data['image']
        plant_name = request_serializer.validated_data['selected_plant_name']

        try:
            result = predict_plant_disease(image, plant_name)
        except ModelNotConfiguredError:
            return Response(
                {
                    'error_code': 'MODEL_NOT_CONFIGURED',
                    'detail': (
                        'Plant disease prediction is unavailable because no '
                        'inference model is configured.'
                    ),
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except InvalidPlantImageError as exc:
            return Response(
                {
                    'error_code': 'INVALID_IMAGE',
                    'detail': str(exc),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        except ModelInferenceError:
            return Response(
                {
                    'error_code': 'MODEL_INFERENCE_FAILED',
                    'detail': 'The plant disease model could not complete this prediction. Please try again later.',
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        result_serializer = InferenceResultSerializer(
            data={
                'disease_name': result.disease_name,
                'confidence_score': result.confidence_score,
            }
        )
        if not result_serializer.is_valid():
            return Response(
                {
                    'error_code': 'INVALID_INFERENCE_RESULT',
                    'detail': 'The configured inference service returned an invalid result.',
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )

        result_data = result_serializer.validated_data
        disease_information = DiseaseInformation.objects.filter(
            disease_name__iexact=result_data['disease_name'],
            supported_plant__iexact=plant_name,
        ).first()
        image.seek(0)
        prediction = PredictionHistory.objects.create(
            user=request.user,
            image=image,
            selected_plant_name=plant_name,
            predicted_disease=result_data['disease_name'],
            disease_information=disease_information,
            confidence_score=result_data['confidence_score'],
            status=PredictionHistory.Status.COMPLETED,
        )
        return Response(
            PredictionHistorySerializer(
                prediction,
                context={'request': request},
            ).data,
            status=status.HTTP_201_CREATED,
        )


class PredictionHistoryListView(generics.ListAPIView):
    permission_classes = (IsAuthenticated,)
    serializer_class = PredictionHistorySerializer

    def get_queryset(self):
        return PredictionHistory.objects.filter(user=self.request.user).select_related(
            'disease_information'
        )


class PredictionHistoryDetailView(generics.RetrieveAPIView):
    permission_classes = (IsAuthenticated,)
    serializer_class = PredictionHistorySerializer

    def get_queryset(self):
        return PredictionHistory.objects.filter(user=self.request.user).select_related(
            'disease_information'
        )


class DiseaseInformationListView(generics.ListAPIView):
    permission_classes = (IsAuthenticated,)
    serializer_class = DiseaseInformationSerializer
    queryset = DiseaseInformation.objects.all()
