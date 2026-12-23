from rest_framework.permissions import BasePermission

from apps.users.models import UserRole


class IsCommunityModerator(BasePermission):
    def has_permission(self, request, view):
        return (
            request.user.is_authenticated
            and request.user.role in (UserRole.ADMIN, UserRole.MODERATOR)
        )


class IsPostOwnerOrCommunityModerator(BasePermission):
    def has_object_permission(self, request, view, obj):
        return (
            request.user.role in (UserRole.ADMIN, UserRole.MODERATOR)
            or obj.author_id == request.user.pk
        )


class IsCommentOwnerOrCommunityModerator(BasePermission):
    def has_object_permission(self, request, view, obj):
        return (
            request.user.role in (UserRole.ADMIN, UserRole.MODERATOR)
            or obj.author_id == request.user.pk
        )
