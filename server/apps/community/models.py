from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models


class PostStatus(models.TextChoices):
    PENDING = 'pending', 'Pending'
    APPROVED = 'approved', 'Approved'
    HIDDEN = 'hidden', 'Hidden'


class CommunityPost(models.Model):
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='community_posts',
    )
    content = models.TextField(blank=True)
    image = models.ImageField(
        upload_to='community/posts/',
        blank=True,
        null=True,
    )
    status = models.CharField(
        max_length=12,
        choices=PostStatus.choices,
        default=PostStatus.PENDING,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'Post {self.pk} by {self.author}'


class CommunityComment(models.Model):
    post = models.ForeignKey(
        CommunityPost,
        on_delete=models.CASCADE,
        related_name='comments',
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='community_comments',
    )
    content = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']

    def __str__(self):
        return f'Comment {self.pk} on post {self.post_id}'


class CommunityLike(models.Model):
    post = models.ForeignKey(
        CommunityPost,
        on_delete=models.CASCADE,
        related_name='likes',
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='community_likes',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=('post', 'user'),
                name='community_like_unique',
            ),
        ]


class CommunityFlag(models.Model):
    post = models.ForeignKey(
        CommunityPost,
        on_delete=models.CASCADE,
        related_name='flags',
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='community_flags',
    )
    reason = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=('post', 'user'),
                name='community_flag_unique',
            ),
        ]


class CommunityChallenge(models.Model):
    title = models.CharField(max_length=120)
    description = models.TextField()
    target_liters = models.PositiveSmallIntegerField(default=500, editable=False)
    prize = models.CharField(max_length=120, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.CheckConstraint(
                condition=models.Q(target_liters=500),
                name='community_challenge_target_500',
            ),
        ]

    def __str__(self):
        return self.title


class WaterContribution(models.Model):
    challenge = models.ForeignKey(
        CommunityChallenge,
        on_delete=models.CASCADE,
        related_name='contributions',
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='community_contributions',
    )
    liters = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.CheckConstraint(
                condition=models.Q(liters__gt=0),
                name='community_liters_gt_zero',
            ),
            models.UniqueConstraint(
                fields=('challenge', 'user'),
                name='community_contribution_unique',
            ),
        ]

    def __str__(self):
        return f'{self.liters}L by {self.user} for {self.challenge}'
