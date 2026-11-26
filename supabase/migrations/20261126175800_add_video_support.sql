-- Add video support to gallery and promotions
-- Add media_type column to gallery_images
alter table public.coconibz_gallery_images
  add column if not exists media_type text not null default 'image' check (media_type in ('image', 'video'));

-- Add media_type column to promotions
alter table public.coconibz_promotions
  add column if not exists media_type text not null default 'image' check (media_type in ('image', 'video'));

-- Update the allowed MIME types for site-marketing bucket to include video formats
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime']
where id = 'site-marketing';

-- Add comment explaining the media_type field
comment on column public.coconibz_gallery_images.media_type is 'Media type: image or video. Determines how the asset is rendered.';
comment on column public.coconibz_promotions.media_type is 'Media type: image or video. Determines how the asset is rendered.';
