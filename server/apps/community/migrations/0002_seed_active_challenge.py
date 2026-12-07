from django.db import migrations


def create_initial_challenge(apps, schema_editor):
    CommunityChallenge = apps.get_model('community', 'CommunityChallenge')
    CommunityChallenge.objects.using(schema_editor.connection.alias).get_or_create(
        title='Water Conservation Month',
        defaults={
            'description': (
                'Save 500L water this month and earn exclusive badges plus '
                'community recognition!'
            ),
            'target_liters': 500,
            'prize': 'Exclusive eco badges',
            'is_active': True,
        },
    )


class Migration(migrations.Migration):

    dependencies = [
        ('community', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(
            create_initial_challenge,
            migrations.RunPython.noop,
        ),
    ]
