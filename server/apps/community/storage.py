from django.db import transaction


def schedule_file_deletion(file_field):
    if file_field and file_field.name:
        storage = file_field.storage
        name = file_field.name
        transaction.on_commit(lambda: storage.delete(name))
