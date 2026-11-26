# Quick Start: Adding Videos to Coconibz Marketing

## 🚀 5-Minute Setup

### Step 1: Upload Your Video (1 minute)
1. Log into your Supabase dashboard
2. Go to **Storage** → **site-marketing**
3. Upload your MP4 video file (keep under 10MB)
4. Copy the file path (e.g., `promotions/summer-sale.mp4`)

### Step 2: Add to Promotions or Gallery (2 minutes)

#### For Promotions (Homepage ads):
Go to **SQL Editor** and run:
```sql
INSERT INTO coconibz_promotions (title, description, object_path, media_type, is_active)
VALUES (
  'Your Promo Title',
  'Short description of your promotion',
  'promotions/your-video.mp4',
  'video',
  true
);
```

#### For Gallery (Photo moments):
```sql
INSERT INTO coconibz_gallery_images (title, alt_text, object_path, media_type, is_active)
VALUES (
  'Fun Moment Title',
  'Description for accessibility',
  'gallery/fun-moment.mp4',
  'video',
  true
);
```

### Step 3: Refresh & Enjoy! (2 minutes)
- Refresh your homepage at http://127.0.0.1:5173/
- Your video should appear automatically
- Gallery videos rotate like photos
- Promotion videos play with controls

---

## 🎯 Video Tips

| Item | Recommendation |
|------|---|
| Format | MP4 (.mp4) |
| Size | Under 10MB |
| Duration | 15-45 seconds |
| Aspect Ratio | 16:9 (landscape) |
| Quality | 1080p minimum |
| Audio | Muted or optional |

---

## 🎬 Example Videos

### Promotion Video SQL:
```sql
INSERT INTO coconibz_promotions (
  title,
  description,
  object_path,
  target_url,
  media_type,
  is_active
) VALUES (
  'Refreshing Summer Vibes',
  'Experience the perfect coconut drink for hot days',
  'promotions/summer-vibes-30sec.mp4',
  '#flavors',
  'video',
  true
);
```

### Gallery Video SQL:
```sql
INSERT INTO coconibz_gallery_images (
  title,
  alt_text,
  object_path,
  media_type,
  is_active
) VALUES (
  'Customer Enjoying COCONIBZ',
  'Happy person drinking fresh COCONIBZ on a beach',
  'gallery/customer-beach.mp4',
  'video',
  true
);
```

---

## ❓ Common Questions

**Q: Can I mix videos and images?**
A: Yes! Set `media_type='image'` for photos and `media_type='video'` for videos.

**Q: What if my video doesn't play?**
A: Check it's MP4 format and under 10MB. Try uploading again.

**Q: Can videos have sound?**
A: Yes, but promotion videos start muted. Users can unmute with controls.

**Q: How often do gallery videos rotate?**
A: Every 20 seconds, like images. Click "Show another" to change manually.

**Q: Can I add links to videos?**
A: Yes! Promotions support `target_url` for clickable videos.

---

## 📱 Testing

- Test on desktop Chrome/Firefox
- Test on mobile Safari/Chrome
- Check video quality looks good
- Verify controls are visible
- Test pause/resume in gallery

---

## 🔧 Technical Details

**Video Support Files:**
- `supabase/migrations/20261126175800_add_video_support.sql` - Database changes
- `index.html` - Gallery video element
- `script.js` - Video rendering logic
- `styles.css` - Video styling

**Default Behavior:**
- All existing images continue to work
- New videos use `media_type='video'`
- Gallery auto-rotates between all media
- Smooth transitions between content

---

## 📞 Support

For more details, see:
- [VIDEO_SUPPORT.md](./VIDEO_SUPPORT.md) - Full documentation
- [IMPLEMENTATION_SUMMARY.md](./IMPLEMENTATION_SUMMARY.md) - Technical overview

Happy video marketing! 🎉
