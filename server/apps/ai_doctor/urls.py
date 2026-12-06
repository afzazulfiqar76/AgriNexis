from django.urls import path

from apps.ai_doctor.views import (
    DiseaseInformationListView,
    PredictionHistoryDetailView,
    PredictionHistoryListView,
    PredictView,
)

urlpatterns = [
    path('predict/', PredictView.as_view(), name='ai-doctor-predict'),
    path('history/', PredictionHistoryListView.as_view(), name='ai-doctor-history'),
    path(
        'history/<int:pk>/',
        PredictionHistoryDetailView.as_view(),
        name='ai-doctor-history-detail',
    ),
    path('diseases/', DiseaseInformationListView.as_view(), name='ai-doctor-diseases'),
]
