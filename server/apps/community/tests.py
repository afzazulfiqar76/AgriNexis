import os
from io import BytesIO
from tempfile import TemporaryDirectory

from PIL import Image
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from apps.community.models import (
    CommunityChallenge,
    CommunityComment,
    CommunityFlag,
    CommunityLike,
    CommunityPost,
    PostStatus,
    WaterContribution,
)
from apps.users.models import User, UserRole


class CommunityApiTests(APITestCase):
    def setUp(self):
        media_dir = TemporaryDirectory()
        self.media_root = media_dir.name
        self.addCleanup(media_dir.cleanup)
        media_settings = override_settings(MEDIA_ROOT=media_dir.name)
        media_settings.enable()
        self.addCleanup(media_settings.disable)

        self.user = User.objects.create_user(
            email='farmer@example.test',
            password='SecurePass123!',
            full_name='Amina Green',
        )
        self.other_user = User.objects.create_user(
            email='farmer2@example.test',
            password='SecurePass123!',
            full_name='Bilal Farm',
        )
        self.client.force_authenticate(self.user)
        self.challenge = CommunityChallenge.objects.get(is_active=True)

    def make_image(self, name='harvest.png', image_format='PNG'):
        buffer = BytesIO()
        Image.new('RGB', (2, 2), color='green').save(buffer, format=image_format)
        content_type = 'image/jpeg' if image_format == 'JPEG' else 'image/png'
        return SimpleUploadedFile(name, buffer.getvalue(), content_type=content_type)

    def test_community_endpoints_require_authentication(self):
        self.client.force_authenticate(user=None)
        response = self.client.get(reverse('community-post-list'))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_existing_jwt_authentication_can_access_community(self):
        self.client.force_authenticate(user=None)
        access_token = RefreshToken.for_user(self.user).access_token
        response = self.client.get(
            reverse('community-post-list'),
            HTTP_AUTHORIZATION=f'Bearer {access_token}',
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('results', response.data)

    def test_post_creation_publishes_post_for_author(self):
        response = self.client.post(
            reverse('community-post-list'),
            {'content': 'Harvest update', 'status': PostStatus.PENDING},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['status'], PostStatus.APPROVED)
        self.assertEqual(response.data['authorId'], str(self.user.pk))
        self.assertEqual(response.data['authorName'], self.user.full_name)
        post = CommunityPost.objects.get(pk=response.data['id'])
        self.assertEqual(post.author, self.user)
        feed = self.client.get(reverse('community-post-list'))
        self.assertEqual(feed.data['results'][0]['id'], post.id)

    def test_published_image_post_supports_like_and_comment_lifecycle(self):
        created = self.client.post(
            reverse('community-post-list'),
            {
                'content': 'Caption for the selected image',
                'image': self.make_image('community-workflow.png'),
            },
            format='multipart',
        )

        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        self.assertEqual(created.data['status'], PostStatus.APPROVED)
        self.assertEqual(created.data['content'], 'Caption for the selected image')
        self.assertTrue(created.data['image'])
        post_id = created.data['id']

        feed = self.client.get(reverse('community-post-list'))
        self.assertEqual(feed.data['results'][0]['id'], post_id)
        self.assertEqual(feed.data['results'][0]['authorId'], str(self.user.pk))

        like_url = reverse('community-post-like', kwargs={'pk': post_id})
        liked = self.client.post(like_url)
        self.assertEqual(liked.data, {'likeCount': 1, 'isLiked': True})
        unliked = self.client.delete(like_url)
        self.assertEqual(unliked.data, {'likeCount': 0, 'isLiked': False})
        self.assertFalse(CommunityLike.objects.filter(post_id=post_id).exists())

        comments_url = reverse('community-post-comments', kwargs={'pk': post_id})
        created_comment = self.client.post(
            comments_url,
            {'content': 'Nice photo!'},
            format='json',
        )
        self.assertEqual(created_comment.status_code, status.HTTP_201_CREATED)
        self.assertEqual(created_comment.data['authorName'], self.user.full_name)
        comment_url = reverse(
            'community-comment-detail',
            kwargs={'post_id': post_id, 'comment_id': created_comment.data['id']},
        )
        edited_comment = self.client.patch(
            comment_url,
            {'content': 'Updated photo comment'},
            format='json',
        )
        self.assertEqual(edited_comment.status_code, status.HTTP_200_OK)
        listed_comments = self.client.get(comments_url)
        self.assertEqual(
            listed_comments.data['results'][0]['content'],
            'Updated photo comment',
        )
        deleted_comment = self.client.delete(comment_url)
        self.assertEqual(deleted_comment.status_code, status.HTTP_200_OK)
        self.assertEqual(deleted_comment.data['commentCount'], 0)
        self.assertFalse(CommunityComment.objects.filter(post_id=post_id).exists())

    def test_text_image_only_and_captioned_posts_are_supported(self):
        text_response = self.client.post(
            reverse('community-post-list'),
            {'content': 'Text only'},
            format='json',
        )
        image_response = self.client.post(
            reverse('community-post-list'),
            {'content': '', 'image': self.make_image()},
            format='multipart',
        )
        caption_response = self.client.post(
            reverse('community-post-list'),
            {'content': 'Caption', 'image': self.make_image('caption.png')},
            format='multipart',
        )

        self.assertEqual(text_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(image_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(caption_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(image_response.data['content'], '')
        self.assertTrue(image_response.data['image'].startswith('http://testserver/'))

    def test_post_requires_text_or_image_and_rejects_empty_text(self):
        empty_response = self.client.post(
            reverse('community-post-list'),
            {'content': '  '},
            format='json',
        )
        invalid_image_response = self.client.post(
            reverse('community-post-list'),
            {
                'content': '',
                'image': SimpleUploadedFile(
                    'notes.txt',
                    b'not an image',
                    content_type='text/plain',
                ),
            },
            format='multipart',
        )

        self.assertEqual(empty_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            invalid_image_response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_image_upload_enforces_five_megabyte_limit(self):
        oversized = SimpleUploadedFile(
            'large.png',
            b'x' * (5 * 1024 * 1024 + 1),
            content_type='image/png',
        )
        response = self.client.post(
            reverse('community-post-list'),
            {'content': '', 'image': oversized},
            format='multipart',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('image', response.data)

    def test_feed_only_lists_approved_posts(self):
        approved = CommunityPost.objects.create(
            author=self.other_user,
            content='Visible post',
            status=PostStatus.APPROVED,
        )
        own_pending = CommunityPost.objects.create(
            author=self.user,
            content='My pending post',
            status=PostStatus.PENDING,
        )
        other_pending = CommunityPost.objects.create(
            author=self.other_user,
            content='Another pending post',
            status=PostStatus.PENDING,
        )

        response = self.client.get(reverse('community-post-list'))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [row['id'] for row in response.data['results']],
            [approved.id],
        )
        for post in (own_pending, other_pending):
            with self.subTest(post=post.pk):
                detail = self.client.get(
                    reverse('community-post-detail', kwargs={'pk': post.pk}),
                )
                self.assertEqual(detail.status_code, status.HTTP_404_NOT_FOUND)

        pending_update = self.client.patch(
            reverse('community-post-detail', kwargs={'pk': own_pending.pk}),
            {'content': 'This should remain hidden.'},
            format='json',
        )
        pending_delete = self.client.delete(
            reverse('community-post-detail', kwargs={'pk': own_pending.pk}),
        )
        self.assertEqual(pending_update.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(pending_delete.status_code, status.HTTP_404_NOT_FOUND)
        self.assertTrue(CommunityPost.objects.filter(pk=own_pending.pk).exists())

        moderator = User.objects.create_user(
            email='feed-moderator@example.test',
            password='SecurePass123!',
            full_name='Feed Moderator',
            role=UserRole.MODERATOR,
        )
        self.client.force_authenticate(moderator)
        moderator_feed = self.client.get(reverse('community-post-list'))
        moderation_queue = self.client.get(
            reverse('community-moderation-post-list'),
        )
        self.assertEqual(
            [row['id'] for row in moderator_feed.data['results']],
            [approved.id],
        )
        self.assertEqual(
            {row['id'] for row in moderation_queue.data},
            {approved.id, own_pending.id, other_pending.id},
        )

    def test_pending_posts_cannot_be_liked_or_commented(self):
        pending = CommunityPost.objects.create(
            author=self.user,
            content='Awaiting review',
            status=PostStatus.PENDING,
        )

        like = self.client.post(
            reverse('community-post-like', kwargs={'pk': pending.pk}),
        )
        comments = self.client.get(
            reverse('community-post-comments', kwargs={'pk': pending.pk}),
        )
        create_comment = self.client.post(
            reverse('community-post-comments', kwargs={'pk': pending.pk}),
            {'content': 'This should not be public yet.'},
            format='json',
        )

        self.assertEqual(like.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(comments.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(create_comment.status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(CommunityLike.objects.filter(post=pending).exists())
        self.assertFalse(CommunityComment.objects.filter(post=pending).exists())

    def test_user_cannot_edit_another_users_post(self):
        post = CommunityPost.objects.create(
            author=self.other_user,
            content="Another farmer's post",
            status=PostStatus.APPROVED,
        )

        response = self.client.patch(
            reverse('community-post-detail', kwargs={'pk': post.pk}),
            {'content': 'Edited'},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        post.refresh_from_db()
        self.assertEqual(post.content, "Another farmer's post")

    def test_post_accepts_multipart_image_upload(self):
        response = self.client.post(
            reverse('community-post-list'),
            {'content': 'Harvest photo', 'image': self.make_image()},
            format='multipart',
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['image'])
        post = CommunityPost.objects.get(pk=response.data['id'])
        self.assertTrue(post.image.name.startswith('community/posts/'))

    def test_image_can_be_replaced_removed_and_post_deleted_by_owner(self):
        post = CommunityPost.objects.create(
            author=self.user,
            content='Original',
            image=self.make_image('original.png'),
            status=PostStatus.APPROVED,
        )
        original_path = post.image.path

        caption_response = self.client.patch(
            reverse('community-post-detail', kwargs={'pk': post.pk}),
            {'content': 'Caption updated without changing the image'},
            format='multipart',
        )
        self.assertEqual(caption_response.status_code, status.HTTP_200_OK)
        post.refresh_from_db()
        self.assertEqual(post.content, 'Caption updated without changing the image')
        self.assertEqual(post.image.path, original_path)
        self.assertTrue(os.path.exists(original_path))

        with self.captureOnCommitCallbacks(execute=True):
            replace_response = self.client.patch(
                reverse('community-post-detail', kwargs={'pk': post.pk}),
                {'image': self.make_image('replacement.png')},
                format='multipart',
            )
        self.assertEqual(replace_response.status_code, status.HTTP_200_OK)
        self.assertFalse(os.path.exists(original_path))
        post.refresh_from_db()
        replacement_path = post.image.path
        self.assertTrue(os.path.exists(replacement_path))

        with self.captureOnCommitCallbacks(execute=True):
            remove_response = self.client.patch(
                reverse('community-post-detail', kwargs={'pk': post.pk}),
                {'remove_image': 'true'},
                format='multipart',
            )
        self.assertEqual(remove_response.status_code, status.HTTP_200_OK)
        self.assertIsNone(remove_response.data['image'])
        self.assertFalse(os.path.exists(replacement_path))

        with self.captureOnCommitCallbacks(execute=True):
            delete_response = self.client.delete(
                reverse('community-post-detail', kwargs={'pk': post.pk}),
            )
        self.assertEqual(delete_response.status_code, status.HTTP_204_NO_CONTENT)

        image_post = CommunityPost.objects.create(
            author=self.user,
            content='',
            image=self.make_image('delete.png'),
            status=PostStatus.APPROVED,
        )
        deleted_path = image_post.image.path
        with self.captureOnCommitCallbacks(execute=True):
            final_delete = self.client.delete(
                reverse('community-post-detail', kwargs={'pk': image_post.pk}),
            )
        self.assertEqual(final_delete.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(os.path.exists(deleted_path))

    def test_post_owner_can_delete_but_other_users_cannot(self):
        post = CommunityPost.objects.create(
            author=self.other_user,
            content='Owned by another user',
            status=PostStatus.APPROVED,
        )
        response = self.client.delete(
            reverse('community-post-detail', kwargs={'pk': post.pk}),
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        post.refresh_from_db()
        self.assertEqual(post.author, self.other_user)

    def test_comments_likes_and_flags_are_persisted(self):
        post = CommunityPost.objects.create(
            author=self.other_user,
            content='Approved post',
            status=PostStatus.APPROVED,
        )

        comment_response = self.client.post(
            reverse('community-post-comments', kwargs={'pk': post.pk}),
            {'content': 'Helpful tip!'},
            format='json',
        )
        like_response = self.client.post(
            reverse('community-post-like', kwargs={'pk': post.pk}),
            format='json',
        )
        flag_response = self.client.post(
            reverse('community-post-flag', kwargs={'pk': post.pk}),
            {'reason': 'Needs review'},
            format='json',
        )

        self.assertEqual(comment_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(like_response.data['likeCount'], 1)
        self.assertEqual(flag_response.data['flags'], 1)
        self.assertEqual(CommunityComment.objects.filter(post=post).count(), 1)
        self.assertEqual(CommunityLike.objects.filter(post=post).count(), 1)
        self.assertEqual(CommunityFlag.objects.filter(post=post).count(), 1)

    def test_duplicate_likes_return_current_user_state_and_total(self):
        post = CommunityPost.objects.create(
            author=self.other_user,
            content='Approved post',
            status=PostStatus.APPROVED,
        )

        first = self.client.post(
            reverse('community-post-like', kwargs={'pk': post.pk}),
        )
        second = self.client.post(
            reverse('community-post-like', kwargs={'pk': post.pk}),
        )
        feed = self.client.get(reverse('community-post-list'))
        self.assertEqual(first.data, {'likeCount': 1, 'isLiked': True})
        self.assertEqual(second.data, {'likeCount': 1, 'isLiked': True})
        self.assertTrue(feed.data['results'][0]['isLiked'])
        self.assertEqual(feed.data['results'][0]['likeCount'], 1)

        unlike = self.client.delete(
            reverse('community-post-like', kwargs={'pk': post.pk}),
        )
        self.assertEqual(unlike.data, {'likeCount': 0, 'isLiked': False})

    def test_comment_listing_empty_validation_and_owner_delete(self):
        post = CommunityPost.objects.create(
            author=self.other_user,
            content='Approved post',
            status=PostStatus.APPROVED,
        )
        empty = self.client.post(
            reverse('community-post-comments', kwargs={'pk': post.pk}),
            {'content': '   '},
            format='json',
        )
        created = self.client.post(
            reverse('community-post-comments', kwargs={'pk': post.pk}),
            {'content': 'Useful tip'},
            format='json',
        )
        comments = self.client.get(
            reverse('community-post-comments', kwargs={'pk': post.pk}),
        )
        comment_id = created.data['id']
        self.client.force_authenticate(self.other_user)
        forbidden = self.client.delete(
            reverse(
                'community-comment-detail',
                kwargs={'post_id': post.pk, 'comment_id': comment_id},
            ),
        )
        self.client.force_authenticate(self.user)
        deleted = self.client.delete(
            reverse(
                'community-comment-detail',
                kwargs={'post_id': post.pk, 'comment_id': comment_id},
            ),
        )

        self.assertEqual(empty.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(created.data['commentCount'], 1)
        self.assertEqual(len(comments.data['results']), 1)
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(deleted.status_code, status.HTTP_200_OK)
        self.assertEqual(deleted.data['commentCount'], 0)
        self.assertEqual(CommunityComment.objects.filter(post=post).count(), 0)

    def test_comment_edit_is_limited_to_owner_and_moderators(self):
        post = CommunityPost.objects.create(
            author=self.other_user,
            content='Approved post',
            status=PostStatus.APPROVED,
        )
        comment = CommunityComment.objects.create(
            post=post,
            author=self.user,
            content='Original comment',
        )
        detail_url = reverse(
            'community-comment-detail',
            kwargs={'post_id': post.pk, 'comment_id': comment.pk},
        )

        self.client.force_authenticate(self.other_user)
        forbidden = self.client.patch(
            detail_url,
            {'content': 'Unauthorized edit'},
            format='json',
        )
        self.client.force_authenticate(self.user)
        empty = self.client.patch(
            detail_url,
            {'content': '   '},
            format='json',
        )
        updated = self.client.patch(
            detail_url,
            {'content': 'Updated by author'},
            format='json',
        )

        moderator = User.objects.create_user(
            email='comment-moderator@example.test',
            password='SecurePass123!',
            full_name='Comment Moderator',
            role=UserRole.MODERATOR,
        )
        self.client.force_authenticate(moderator)
        moderated = self.client.patch(
            detail_url,
            {'content': 'Updated by moderator'},
            format='json',
        )

        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(empty.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(updated.status_code, status.HTTP_200_OK)
        self.assertEqual(updated.data['content'], 'Updated by author')
        self.assertEqual(moderated.status_code, status.HTTP_200_OK)
        self.assertEqual(moderated.data['content'], 'Updated by moderator')
        comment.refresh_from_db()
        self.assertEqual(comment.content, 'Updated by moderator')

    def test_moderators_and_admins_can_moderate_posts(self):
        post = CommunityPost.objects.create(
            author=self.other_user,
            content='Pending moderation',
        )
        response = self.client.patch(
            reverse(
                'community-moderation-post-detail',
                kwargs={'pk': post.pk},
            ),
            {'status': PostStatus.APPROVED},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        moderator = User.objects.create_user(
            email='moderator@example.test',
            password='SecurePass123!',
            full_name='Community Moderator',
            role=UserRole.MODERATOR,
        )
        self.client.force_authenticate(moderator)
        response = self.client.patch(
            reverse(
                'community-moderation-post-detail',
                kwargs={'pk': post.pk},
            ),
            {'status': PostStatus.APPROVED},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        post.refresh_from_db()
        self.assertEqual(post.status, PostStatus.APPROVED)

        admin = User.objects.create_user(
            email='admin@example.test',
            password='SecurePass123!',
            full_name='Community Admin',
            role=UserRole.ADMIN,
        )
        self.client.force_authenticate(admin)
        removed = self.client.delete(
            reverse(
                'community-moderation-post-detail',
                kwargs={'pk': post.pk},
            ),
        )
        self.assertEqual(removed.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(CommunityPost.objects.filter(pk=post.pk).exists())

    def test_challenge_target_and_contribution_can_be_created_then_updated(self):
        created = self.client.post(
            reverse('community-contribution-create'),
            {'liters': 200},
            format='json',
        )
        updated = self.client.put(
            reverse('community-contribution-create'),
            {'liters': 300},
            format='json',
        )
        challenge_response = self.client.get(
            reverse('community-active-challenge'),
        )
        leaderboard_response = self.client.get(
            reverse('community-leaderboard'),
        )

        self.assertEqual(challenge_response.status_code, status.HTTP_200_OK)
        self.assertEqual(challenge_response.data['targetLiters'], 500)
        self.assertEqual(challenge_response.data['savedLiters'], 300)
        self.assertEqual(challenge_response.data['myContribution'], 300)
        self.assertEqual(challenge_response.data['progress'], 60)
        self.assertFalse(challenge_response.data['isComplete'])
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        self.assertEqual(updated.status_code, status.HTTP_200_OK)
        self.assertEqual(
            WaterContribution.objects.filter(
                challenge=self.challenge,
                user=self.user,
            ).count(),
            1,
        )
        completed = self.client.patch(
            reverse('community-contribution-create'),
            {'liters': 500},
            format='json',
        )
        completed_challenge = self.client.get(
            reverse('community-active-challenge'),
        )
        self.assertEqual(completed.status_code, status.HTTP_200_OK)
        self.assertEqual(completed_challenge.data['progress'], 100)
        self.assertTrue(completed_challenge.data['isComplete'])

    def test_leaderboard_uses_liters_and_deterministic_ties(self):
        WaterContribution.objects.create(
            challenge=self.challenge,
            user=self.user,
            liters=250,
        )
        WaterContribution.objects.create(
            challenge=self.challenge,
            user=self.other_user,
            liters=250,
        )
        response = self.client.get(reverse('community-leaderboard'))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data[0]['liters'], 250)
        self.assertEqual(response.data[0]['progress'], 50)
        self.assertEqual(response.data[0]['rank'], 1)
        self.assertEqual(response.data[1]['rank'], 2)
        self.assertLessEqual(response.data[0]['username'], response.data[1]['username'])

    def test_contributions_must_be_positive(self):
        for payload in ({'liters': 0}, {'liters': -1}, {'liters': 'invalid'}, {}):
            with self.subTest(payload=payload):
                response = self.client.post(
                    reverse('community-contribution-create'),
                    payload,
                    format='json',
                )
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        self.assertFalse(WaterContribution.objects.filter(user=self.user).exists())
