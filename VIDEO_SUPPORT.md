# Video Support for Marketing - Implementation Guide

## Overview
You can now add videos to your homepage marketing content! Both the **Promotions Section** and **Gallery Section** now support video media in addition to images.

## Database Changes

A new migration file has been created: `20261126175800_add_video_support.sql`

This migration adds:
- `media_type` column to both `coconibz_promotions` and `coconibz_gallery_images` tables
- Updated storage bucket MIME type allowlist to include video formats: `mp4`, `webm`, `quicktime`

**Supported Video Formats:**
- MP4 (.mp4)
- WebM (.webm)
- QuickTime (.mov, .qt)

## How to Add Videos

### In the Admin Portal

1. **For Promotions** (Good things to try section):
   - Upload your video file to the site-marketing storage bucket
   - Create a new promotion entry in the `coconibz_promotions` table
   - Set `media_type` to `'video'` (or `'image'` for images)
   - Fill in other fields: title, description, object_path (file path), target_url (optional)

2. **For Gallery** (Little moments, shared section):
   - Upload your video file to the site-marketing storage bucket
   - Create a new gallery entry in the `coconibz_gallery_images` table
   - Set `media_type` to `'video'` (or `'image'` for images)
   - Fill in: title (optional), alt_text, object_path

### Database Records Example

**Promotions with video:**
```sql
INSERT INTO public.coconibz_promotions (
  title,
  description,
  object_path,
  target_url,
  media_type,
  is_active
) VALUES (
  'Summer Campaign Video',
  'Check out our latest summer campaign featuring fresh coconut drinks!',
  'promotions/summer-2024.mp4',
  'https://example.com/campaign',
  'video',
  true
);
```

**Gallery with video:**
```sql
INSERT INTO public.coconibz_gallery_images (
  title,
  alt_text,
  object_path,
  media_type,
  is_active
) VALUES (
  'Customer Enjoying COCONIBZ',
  'A happy customer enjoying a refreshing COCONIBZ coconut drink on a sunny day',
  'gallery/customer-moment-001.mp4',
  'video',
  true
);
```

## Frontend Changes

### HTML Updates
- Added `<video>` element to gallery stage with `<source>` tag
- Video player includes standard browser controls

### JavaScript Updates
1. **New helper function**: `getVideoMimeType(path)` - Automatically determines video format from file extension
2. **Updated `renderPromotions()`** - Handles both image and video promotion cards
3. **Updated `showGalleryImage()`** - Displays either video or image based on media_type
4. **Updated `loadPromotions()`** - Queries now include `media_type` field
5. **Updated `loadGallery()`** - Queries now include `media_type` field

### CSS Updates
- Added styling for `<video>` elements in promotion cards
- Added styling for `<video>` element in gallery stage
- Videos maintain the same aspect ratio and sizing as images (4:3 for promotions, 16:9 for gallery)

## Features

### Promotions Section
- **Image mode**: Displays image with text overlay and "Learn more" link
- **Video mode**: Displays muted video with controls, text overlay, and optional link
- Videos autoload with standard browser controls

### Gallery Section
- **Auto-rotation**: Gallery automatically rotates between images and videos every 20 seconds
- **Manual navigation**: "Show another" button cycles through media
- **Pause/Resume**: Users can pause/resume the automatic rotation
- **Video controls**: Full playback controls for video content

## Best Practices

1. **Video Format**: Use MP4 (.mp4) for best browser compatibility
2. **File Size**: Keep videos under 10MB for optimal loading performance
3. **Duration**: Keep promotional videos to 15-30 seconds
4. **Gallery Videos**: Keep gallery videos under 1 minute for smooth rotation
5. **Thumbnails**: Provide high-quality first frames for good visual impact
6. **Alt Text**: For videos, provide descriptive alt_text for accessibility

## Fallback Behavior

- If a video file fails to load, the browser's native video player shows an error
- The system gracefully degrades if video format is not supported
- All existing image-based promotions and gallery content continues to work without changes

## Migration Guide

If you're updating an existing Coconibz installation:

1. Run the migration: `supabase migration up`
2. The `media_type` column defaults to `'image'` for all existing records
3. Upload video files to the site-marketing bucket
4. Update or create new promotion/gallery records with `media_type='video'`

No action needed for existing image-only content - it will continue to work with the default media_type value.
