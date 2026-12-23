from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.community.views import (
    ActiveChallengeView,
    CommunityCommentDetailView,
    CommunityLeaderboardView,
    CommunityModerationViewSet,
    CommunityPostViewSet,
    WaterContributionCreateView,
)

router = DefaultRouter()
router.register('posts', CommunityPostViewSet, basename='community-post')
router.register(
    'moderation/posts',
    CommunityModerationViewSet,
    basename='community-moderation-post',
)

urlpatterns = [
    path('', include(router.urls)),
    path(
        'posts/<int:post_id>/comments/<int:comment_id>/',
        CommunityCommentDetailView.as_view(),
        name='community-comment-detail',
    ),
    path(
        'challenge/active/',
        ActiveChallengeView.as_view(),
        name='community-active-challenge',
    ),
    path(
        'challenge/contributions/',
        WaterContributionCreateView.as_view(),
        name='community-contribution-create',
    ),
    path(
        'leaderboard/',
        CommunityLeaderboardView.as_view(),
        name='community-leaderboard',
    ),
]
