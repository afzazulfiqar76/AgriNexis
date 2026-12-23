from django.db.models import Count, Exists, OuterRef, Sum
from django.shortcuts import get_object_or_404
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound
from rest_framework.generics import GenericAPIView
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.community.models import (
    CommunityComment,
    CommunityFlag,
    CommunityLike,
    CommunityPost,
    PostStatus,
    WaterContribution,
)
from apps.community.pagination import CommunityPagination
from apps.community.permissions import (
    IsCommentOwnerOrCommunityModerator,
    IsCommunityModerator,
    IsPostOwnerOrCommunityModerator,
)
from apps.community.storage import schedule_file_deletion
from apps.community.serializers import (
    CommunityChallengeSerializer,
    CommunityCommentSerializer,
    CommunityFlagSerializer,
    CommunityModerationPostSerializer,
    CommunityPostSerializer,
    WaterContributionSerializer,
    active_challenge_queryset,
)


def get_active_challenge():
    challenge = active_challenge_queryset().first()
    if challenge is None:
        raise NotFound('There is no active community challenge.')
    return challenge


class CommunityPostViewSet(viewsets.ModelViewSet):
    serializer_class = CommunityPostSerializer
    permission_classes = (IsAuthenticated,)
    pagination_class = CommunityPagination
    parser_classes = (JSONParser, FormParser, MultiPartParser)

    def get_queryset(self):
        queryset = (
            CommunityPost.objects.select_related('author')
            .annotate(
                like_count=Count('likes', distinct=True),
                comment_count=Count('comments', distinct=True),
                flag_count=Count('flags', distinct=True),
                is_liked=Exists(
                    CommunityLike.objects.filter(
                        post_id=OuterRef('pk'),
                        user_id=self.request.user.pk,
                    )
                ),
            )
            .order_by('-created_at')
        )
        return queryset.filter(status=PostStatus.APPROVED)

    def get_permissions(self):
        permissions = [IsAuthenticated()]
        if self.action in ('update', 'partial_update', 'destroy'):
            permissions.append(IsPostOwnerOrCommunityModerator())
        return permissions

    def perform_create(self, serializer):
        serializer.save(author=self.request.user, status=PostStatus.APPROVED)

    def perform_destroy(self, instance):
        image = instance.image
        super().perform_destroy(instance)
        schedule_file_deletion(image)

    @action(detail=True, methods=['get', 'post'])
    def comments(self, request, pk=None):
        post = self.get_object()
        if post.status != PostStatus.APPROVED:
            raise NotFound('Comments are only available on approved posts.')

        if request.method == 'GET':
            comments = post.comments.select_related('author').all()
            paginator = CommunityPagination()
            page = paginator.paginate_queryset(comments, request, view=self)
            serializer = CommunityCommentSerializer(
                page,
                many=True,
                context=self.get_serializer_context(),
            )
            return paginator.get_paginated_response(serializer.data)

        serializer = CommunityCommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        comment = serializer.save(post=post, author=request.user)
        return Response(
            {
                **CommunityCommentSerializer(
                    comment,
                    context=self.get_serializer_context(),
                ).data,
                'commentCount': post.comments.count(),
            },
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=['post', 'delete'])
    def like(self, request, pk=None):
        post = self.get_object()
        if post.status != PostStatus.APPROVED:
            raise NotFound('Only approved posts can be liked.')

        if request.method == 'POST':
            CommunityLike.objects.get_or_create(post=post, user=request.user)
        else:
            CommunityLike.objects.filter(post=post, user=request.user).delete()

        return Response({
            'likeCount': post.likes.count(),
            'isLiked': request.method == 'POST',
        })

    @action(detail=True, methods=['post'])
    def flag(self, request, pk=None):
        post = self.get_object()
        if post.status != PostStatus.APPROVED:
            raise NotFound('Only approved posts can be flagged.')

        serializer = CommunityFlagSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        CommunityFlag.objects.get_or_create(
            post=post,
            user=request.user,
            defaults=serializer.validated_data,
        )
        return Response({'flags': post.flags.count()})


class CommunityModerationViewSet(viewsets.ModelViewSet):
    serializer_class = CommunityModerationPostSerializer
    permission_classes = (IsAuthenticated, IsCommunityModerator)
    http_method_names = ('get', 'patch', 'delete', 'head', 'options')

    def get_queryset(self):
        return (
            CommunityPost.objects.select_related('author')
            .annotate(flag_count=Count('flags', distinct=True))
            .order_by('-created_at')
        )

    def perform_destroy(self, instance):
        image = instance.image
        super().perform_destroy(instance)
        schedule_file_deletion(image)


class CommunityCommentDetailView(APIView):
    permission_classes = (IsAuthenticated, IsCommentOwnerOrCommunityModerator)

    def patch(self, request, post_id, comment_id):
        comment = get_object_or_404(
            CommunityComment.objects.select_related('post'),
            pk=comment_id,
            post_id=post_id,
        )
        self.check_object_permissions(request, comment)
        serializer = CommunityCommentSerializer(
            comment,
            data=request.data,
            partial=True,
            context={'request': request},
        )
        serializer.is_valid(raise_exception=True)
        updated_comment = serializer.save()
        return Response({
            **CommunityCommentSerializer(
                updated_comment,
                context={'request': request},
            ).data,
            'commentCount': updated_comment.post.comments.count(),
        })

    def delete(self, request, post_id, comment_id):
        comment = get_object_or_404(
            CommunityComment.objects.select_related('post'),
            pk=comment_id,
            post_id=post_id,
        )
        self.check_object_permissions(request, comment)
        post = comment.post
        comment.delete()
        return Response({'commentCount': post.comments.count()})


class ActiveChallengeView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        challenge = get_active_challenge()
        serializer = CommunityChallengeSerializer(
            challenge,
            context={'request': request},
        )
        return Response(serializer.data)


class WaterContributionCreateView(GenericAPIView):
    serializer_class = WaterContributionSerializer
    permission_classes = (IsAuthenticated,)

    def _save_contribution(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        challenge = get_active_challenge()
        contribution, created = WaterContribution.objects.update_or_create(
            challenge=challenge,
            user=request.user,
            defaults={'liters': serializer.validated_data['liters']},
        )
        response_data = self.get_serializer(contribution).data
        response_data['created'] = created
        return Response(
            response_data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def post(self, request):
        return self._save_contribution(request)

    def put(self, request):
        return self._save_contribution(request)

    def patch(self, request):
        return self._save_contribution(request)


class CommunityLeaderboardView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        challenge = get_active_challenge()
        scores = (
            WaterContribution.objects.filter(challenge=challenge)
            .values('user_id', 'user__full_name')
            .annotate(liters=Sum('liters'))
            .order_by('-liters', 'user__full_name', 'user_id')[:10]
        )

        leaderboard = [
            {
                'id': str(row['user_id']),
                'rank': rank,
                'name': row['user__full_name'],
                'username': row['user__full_name'],
                'liters': row['liters'],
                'contributedLiters': row['liters'],
                'points': row['liters'],
                'score': row['liters'],
                'progress': min(
                    100,
                    round(row['liters'] * 100 / challenge.target_liters),
                ),
                'isComplete': row['liters'] >= challenge.target_liters,
                'isCurrentUser': row['user_id'] == request.user.pk,
            }
            for rank, row in enumerate(scores, start=1)
        ]
        return Response(leaderboard)
