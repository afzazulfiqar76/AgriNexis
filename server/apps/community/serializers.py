from django.db.models import Count, Sum
from django.utils.timesince import timesince
from PIL import Image, UnidentifiedImageError
from rest_framework import serializers
from rest_framework.exceptions import ValidationError

from apps.community.models import (
    CommunityChallenge,
    CommunityComment,
    CommunityPost,
    PostStatus,
    WaterContribution,
)
from apps.community.storage import schedule_file_deletion

MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024
ALLOWED_IMAGE_FORMATS = {'JPEG', 'PNG', 'WEBP'}


def _initials(name):
    parts = name.strip().split()
    return ''.join(part[0].upper() for part in parts[:2])


def validate_community_image(image):
    if image.size > MAX_IMAGE_SIZE_BYTES:
        raise ValidationError('Images must be 5 MB or smaller.')

    try:
        image.seek(0)
        with Image.open(image) as uploaded_image:
            image_format = uploaded_image.format
            uploaded_image.verify()
    except (UnidentifiedImageError, OSError, ValueError) as error:
        raise ValidationError('Upload a valid JPEG, PNG, or WebP image.') from error
    finally:
        image.seek(0)

    if image_format not in ALLOWED_IMAGE_FORMATS:
        raise ValidationError('Upload a valid JPEG, PNG, or WebP image.')


class CommunityPostSerializer(serializers.ModelSerializer):
    authorId = serializers.CharField(source='author_id', read_only=True)
    authorName = serializers.CharField(source='author.full_name', read_only=True)
    authorProfileImage = serializers.ImageField(
        source='author.profile_image',
        read_only=True,
    )
    initials = serializers.SerializerMethodField(method_name='get_initials')
    timeAgo = serializers.SerializerMethodField(method_name='get_time_ago')
    likeCount = serializers.SerializerMethodField(method_name='get_like_count')
    commentCount = serializers.SerializerMethodField(method_name='get_comment_count')
    isLiked = serializers.SerializerMethodField(method_name='get_is_liked')
    content = serializers.CharField(required=False, allow_blank=True)
    image = serializers.ImageField(
        required=False,
        allow_null=True,
        validators=[validate_community_image],
    )
    remove_image = serializers.BooleanField(write_only=True, required=False)
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)

    class Meta:
        model = CommunityPost
        fields = (
            'id',
            'authorId',
            'authorName',
            'authorProfileImage',
            'initials',
            'timeAgo',
            'content',
            'likeCount',
            'commentCount',
            'isLiked',
            'image',
            'remove_image',
            'status',
            'createdAt',
        )
        read_only_fields = (
            'id',
            'authorId',
            'authorName',
            'authorProfileImage',
            'status',
            'createdAt',
        )

    def validate(self, attrs):
        remove_image = attrs.get('remove_image', False)
        new_image = attrs.get('image')
        if remove_image and new_image:
            raise serializers.ValidationError(
                {'image': 'Choose a replacement image or remove the current image, not both.'}
            )

        content = attrs.get(
            'content',
            self.instance.content if self.instance else '',
        ).strip()
        current_image = self.instance.image if self.instance else None
        final_image = None if remove_image else attrs.get('image', current_image)
        if not content and not final_image:
            raise serializers.ValidationError(
                {'content': 'A post must include text or an image.'}
            )

        attrs['content'] = content
        return attrs

    def create(self, validated_data):
        validated_data.pop('remove_image', False)
        return super().create(validated_data)

    def get_initials(self, obj):
        return _initials(obj.author.full_name)

    def get_time_ago(self, obj):
        return f'{timesince(obj.created_at)} ago'

    def get_like_count(self, obj):
        count = getattr(obj, 'like_count', None)
        return count if count is not None else obj.likes.count()

    def get_comment_count(self, obj):
        count = getattr(obj, 'comment_count', None)
        return count if count is not None else obj.comments.count()

    def get_is_liked(self, obj):
        is_liked = getattr(obj, 'is_liked', None)
        if is_liked is not None:
            return is_liked
        request = self.context.get('request')
        return bool(
            request
            and request.user.is_authenticated
            and obj.likes.filter(user=request.user).exists()
        )

    def update(self, instance, validated_data):
        remove_image = validated_data.pop('remove_image', False)
        old_image = instance.image
        if remove_image:
            validated_data['image'] = None

        updated = super().update(instance, validated_data)
        if old_image and old_image.name != updated.image.name:
            schedule_file_deletion(old_image)
        return updated


class CommunityCommentSerializer(serializers.ModelSerializer):
    authorId = serializers.CharField(source='author_id', read_only=True)
    authorName = serializers.CharField(source='author.full_name', read_only=True)
    initials = serializers.SerializerMethodField(method_name='get_initials')
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)
    content = serializers.CharField(trim_whitespace=True)

    class Meta:
        model = CommunityComment
        fields = ('id', 'authorId', 'authorName', 'initials', 'content', 'createdAt')
        read_only_fields = (
            'id',
            'authorId',
            'authorName',
            'initials',
            'createdAt',
        )

    def get_initials(self, obj):
        return _initials(obj.author.full_name)


class CommunityModerationPostSerializer(serializers.ModelSerializer):
    author = serializers.CharField(source='author.full_name', read_only=True)
    flags = serializers.SerializerMethodField(method_name='get_flag_count')
    image = serializers.ImageField(read_only=True)
    date = serializers.DateTimeField(
        source='created_at',
        format='%Y-%m-%d',
        read_only=True,
    )
    status = serializers.ChoiceField(choices=PostStatus.choices)

    class Meta:
        model = CommunityPost
        fields = ('id', 'author', 'content', 'image', 'flags', 'status', 'date')
        read_only_fields = ('id', 'author', 'content', 'flags', 'date')

    def get_flag_count(self, obj):
        count = getattr(obj, 'flag_count', None)
        return count if count is not None else obj.flags.count()


class CommunityChallengeSerializer(serializers.ModelSerializer):
    savedLiters = serializers.SerializerMethodField(method_name='get_saved_liters')
    targetLiters = serializers.IntegerField(
        source='target_liters',
        read_only=True,
    )
    progress = serializers.SerializerMethodField(method_name='get_progress')
    participants = serializers.SerializerMethodField(method_name='get_participants')
    isComplete = serializers.SerializerMethodField(method_name='get_is_complete')
    myContribution = serializers.SerializerMethodField(method_name='get_my_contribution')

    class Meta:
        model = CommunityChallenge
        fields = (
            'id',
            'title',
            'description',
            'savedLiters',
            'targetLiters',
            'progress',
            'participants',
            'prize',
            'isComplete',
            'myContribution',
        )

    def get_saved_liters(self, obj):
        total = getattr(obj, 'saved_liters', None)
        if total is None:
            total = obj.contributions.aggregate(total=Sum('liters'))['total']
        return total or 0

    def get_progress(self, obj):
        if not obj.target_liters:
            return 0
        return min(100, round(self.get_saved_liters(obj) * 100 / obj.target_liters))

    def get_participants(self, obj):
        count = getattr(obj, 'participant_count', None)
        if count is None:
            count = (
                obj.contributions.values('user_id')
                .distinct()
                .count()
            )
        return count

    def get_is_complete(self, obj):
        return self.get_saved_liters(obj) >= obj.target_liters

    def get_my_contribution(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return 0
        total = obj.contributions.filter(user=request.user).aggregate(
            total=Sum('liters')
        )['total']
        return total or 0


class WaterContributionSerializer(serializers.ModelSerializer):
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)

    class Meta:
        model = WaterContribution
        fields = ('id', 'liters', 'createdAt')
        read_only_fields = ('id', 'createdAt')

    def validate_liters(self, value):
        if value <= 0:
            raise serializers.ValidationError('Contributed liters must be positive.')
        return value


class CommunityFlagSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, max_length=255)


def active_challenge_queryset():
    return (
        CommunityChallenge.objects.filter(is_active=True)
        .annotate(
            saved_liters=Sum('contributions__liters'),
            participant_count=Count('contributions__user', distinct=True),
        )
        .order_by('-created_at')
    )
