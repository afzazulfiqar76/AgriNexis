import os
import socket

from .base import *  # noqa: F403

DEBUG = True

try:
    _local_ipv4_addresses = {
        address[4][0]
        for address in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)
        if address[4][0] not in ('127.0.0.1', '0.0.0.0')
        and not address[4][0].startswith('169.254.')
    }
except socket.gaierror:
    _local_ipv4_addresses = set()

# Allow the development server to receive requests addressed to this machine on LAN.
ALLOWED_HOSTS = list(dict.fromkeys([*ALLOWED_HOSTS, *_local_ipv4_addresses]))  # noqa: F405

if os.getenv('USE_SQLITE', '').lower() in ('1', 'true', 'yes'):
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': BASE_DIR / 'db.sqlite3',  # noqa: F405
        }
    }
