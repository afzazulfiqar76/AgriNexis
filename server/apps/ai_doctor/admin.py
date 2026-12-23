from django.contrib import admin

from apps.ai_doctor.models import DiseaseInformation


@admin.register(DiseaseInformation)
class DiseaseInformationAdmin(admin.ModelAdmin):
    list_display = ('disease_name', 'supported_plant', 'scientific_or_alternative_name')
    search_fields = (
        'disease_name',
        'scientific_or_alternative_name',
        'supported_plant',
    )
