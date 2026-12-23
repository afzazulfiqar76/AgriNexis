from django.contrib import admin

from apps.community.models import (
    CommunityChallenge,
    CommunityComment,
    CommunityFlag,
    CommunityLike,
    CommunityPost,
    WaterContribution,
)


@admin.register(CommunityPost)
class CommunityPostAdmin(admin.ModelAdmin):
    list_display = ('id', 'author', 'status', 'created_at')
    list_filter = ('status', 'created_at')
    search_fields = ('content', 'author__email', 'author__full_name')
    readonly_fields = ('created_at', 'updated_at')


@admin.register(CommunityChallenge)
class CommunityChallengeAdmin(admin.ModelAdmin):
    list_display = ('title', 'target_liters', 'is_active', 'created_at')
    list_filter = ('is_active',)
    readonly_fields = ('target_liters', 'created_at')


@admin.register(CommunityComment)
class CommunityCommentAdmin(admin.ModelAdmin):
    list_display = ('id', 'post', 'author', 'created_at')
    search_fields = ('content', 'author__email')
    readonly_fields = ('created_at',)


@admin.register(CommunityLike)
class CommunityLikeAdmin(admin.ModelAdmin):
    list_display = ('post', 'user', 'created_at')
    readonly_fields = ('created_at',)


@admin.register(CommunityFlag)
class CommunityFlagAdmin(admin.ModelAdmin):
    list_display = ('post', 'user', 'reason', 'created_at')
    readonly_fields = ('created_at',)


@admin.register(WaterContribution)
class WaterContributionAdmin(admin.ModelAdmin):
    list_display = ('challenge', 'user', 'liters', 'created_at')
    list_filter = ('challenge', 'created_at')
    readonly_fields = ('created_at',)
