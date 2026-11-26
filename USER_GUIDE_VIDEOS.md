# 🎬 Video Marketing Features - User Guide

## What You Can Do Now

### 1. Promotional Videos ("Good things to try" section)

**Features:**
- Upload MP4 videos to showcase promotions
- Display with title, description, and "Learn more" link
- Videos are muted by default (better for auto-play)
- Full browser controls for users
- Same card styling as image promotions
- Seamlessly mix videos and images

**Example:**
```
┌─────────────────────────────────────┐
│  Summer Campaign Video              │  ← Title
│  ▶ ━━━━━━━━━━━━━━━━━ 0:30         │  ← Video Player
│  🔊 ⊙ ⊗ ⊡  ⌛                      │  ← Video Controls
│                                     │
│  "Experience refreshing coconut     │
│   drinks for hot summer days!"      │  ← Description
│  Learn more ↗                       │  ← Call-to-action link
└─────────────────────────────────────┘
```

### 2. Gallery Videos ("Little moments, shared" section)

**Features:**
- Upload videos of real customers enjoying COCONIBZ
- Auto-rotate between images and videos every 20 seconds
- Full playback controls visible
- Beautiful captions overlay
- Manual navigation buttons
- Pause/Resume auto-rotation

**Example:**
```
┌───────────────────────────────────────┐
│                                       │
│  ▶  Happy Customer Beach Moment       │
│  ━━━━━━━━━━━━━━━━━━━━━━ 1:15        │
│  🔊 ⊙ ⊗ ⌛                          │
│                                       │
│  "Customer Enjoying COCONIBZ"         │
│                                       │
└───────────────────────────────────────┘
  [Pause Rotation]  [Show Another]
```

---

## 🎯 Quick Setup (5 Steps)

### Step 1: Prepare Your Video
- Record a short video (15-45 seconds recommended)
- Save as MP4 format
- Keep under 10MB for fast loading

### Step 2: Upload to Supabase
1. Open Supabase Dashboard
2. Click **Storage** → **site-marketing**
3. Upload your MP4 file
4. Note the file path (e.g., `promotions/summer-sale.mp4`)

### Step 3: Add to Database
**For Promotions:**
```sql
INSERT INTO coconibz_promotions 
(title, description, object_path, media_type, is_active)
VALUES 
('Summer Sale', 'Get fresh drinks now!', 'promotions/summer-sale.mp4', 'video', true);
```

**For Gallery:**
```sql
INSERT INTO coconibz_gallery_images 
(title, alt_text, object_path, media_type, is_active)
VALUES 
('Beach Fun', 'Happy customers at beach', 'gallery/beach-moment.mp4', 'video', true);
```

### Step 4: Refresh Your Homepage
- Go to http://127.0.0.1:5173/
- Your video should appear instantly!

### Step 5: Test on Mobile
- Test on iPhone and Android
- Verify video plays smoothly
- Check portrait and landscape modes

---

## 📺 Video Format Guide

### Best Practice Setup
```
Format: MP4 (H.264 video, AAC audio)
Resolution: 1080p (1920x1080)
Frame Rate: 30fps
Bitrate: 2-5 Mbps
Duration: 15-45 seconds
File Size: < 10MB
Aspect Ratio: 16:9 (landscape)
```

### File Name Examples
Good ✅
- `promotions/summer-campaign-30sec.mp4`
- `gallery/customer-beach-moment.mp4`
- `promotions/product-launch.mp4`

Avoid ❌
- `video1.mp4` (not descriptive)
- `Promo-Final-V2-REAL.mp4` (too messy)
- `HIGH RES COCONIBZ.mov` (wrong format)

---

## 🎬 Video Ideas for Coconibz

### Promotion Videos
1. **Product Launch** - Showcase new flavors
2. **Customer Testimonial** - Happy customers drinking COCONIBZ
3. **Behind the Scenes** - Making fresh coconut drinks
4. **Summer Campaign** - Beach lifestyle vibes
5. **Health Benefits** - Quick facts about coconut drinks
6. **Limited Time Offer** - Create urgency for sales

### Gallery Videos
1. **Customer Moments** - Real people enjoying drinks
2. **Social Events** - COCONIBZ at parties/gatherings
3. **Nature Scenes** - Tropical coconut grove footage
4. **Product Close-ups** - Beautiful bottle shots
5. **User Generated** - Customer-submitted content
6. **Day in the Life** - Customer stories

---

## 💡 Pro Tips

### Video Quality
- **Good lighting** = Better video quality
- **Steady camera** = Professional feel
- **Clear audio** = If using sound
- **Quick cuts** = Keeps viewers engaged

### Engagement Tips
- Keep first 3 seconds captivating
- Use text overlays for key messages
- Include your WhatsApp number in promotions
- Tell a story, don't just show product
- End with clear call-to-action

### Performance Tips
- Test videos load quickly
- Keep file sizes under 10MB
- Use MP4 format (best compatibility)
- Compress before uploading
- Test on slow connection

### Accessibility
- Provide good alt_text descriptions
- Use captions for hearing impaired
- Include subtitles for important info
- Describe key moments in alt text

---

## 🔧 Technical Details You Can Ignore

Under the hood, we've:
- Added video support to your database
- Updated the gallery to handle videos
- Added automatic video format detection
- Created video styling that matches images
- Maintained full backward compatibility

**But honestly, all you need to know is:**
1. Upload MP4
2. Add database entry with `media_type='video'`
3. Refresh page
4. See your video!

---

## ✨ Browser Support

| Browser | Support | Note |
|---------|---------|------|
| Chrome | ✅ Full | Best option |
| Firefox | ✅ Full | Also great |
| Safari | ✅ Full | Mobile ready |
| Edge | ✅ Full | Windows users |
| Opera | ✅ Full | Should work |

**Mobile:**
- iOS Safari: ✅ Works great
- Android Chrome: ✅ Works great
- Android Firefox: ✅ Works great

---

## 🐛 If Videos Don't Show

**Troubleshooting:**

1. **Video file not loading?**
   - Check object_path in database matches uploaded file
   - Verify file exists in site-marketing bucket
   - Try different MP4 file

2. **Video appears but no controls?**
   - Try refreshing page
   - Check browser console for errors
   - Verify video element is showing

3. **Video plays too small/large?**
   - Videos scale automatically
   - Check browser zoom level
   - Try full screen mode

4. **Gallery rotation stops?**
   - Works with all media types
   - Rotation continues if video fails
   - Click "Show another" to skip

---

## 📊 Analytics Tips

Consider tracking:
- Video play rate (how many start playing)
- Completion rate (how many watch to end)
- Click-through rate (from promotion videos)
- Engagement time (how long users watch)

This helps you improve future videos!

---

## 🎓 Learning Resources

**Video Format Basics:**
- Video Format: MP4 (most compatible)
- Codec: H.264 (for video)
- Audio: AAC (for sound)
- Bitrate: 2-5 Mbps (quality vs size)

**Free Video Editing Tools:**
- DaVinci Resolve (free, professional)
- CapCut (easy, mobile-friendly)
- OpenShot (simple, desktop)
- Shotcut (powerful, open-source)

**Video Recording Tips:**
- Use phone camera (high quality)
- Shoot in landscape mode (16:9)
- Keep steady (use tripod/stabilizer)
- Good lighting = better quality
- Keep it short and punchy

---

## 🎉 You're Ready!

You now have all the tools to:
- ✅ Create stunning promotional videos
- ✅ Share customer moments
- ✅ Engage your audience
- ✅ Drive traffic to your store
- ✅ Showcase your products

**Next Steps:**
1. Record your first video
2. Upload to Supabase
3. Add database entry
4. Refresh and celebrate! 🎊

---

**Questions?** Check the detailed guides:
- `VIDEO_SUPPORT.md` - Technical reference
- `QUICK_START_VIDEOS.md` - Setup guide
- `IMPLEMENTATION_SUMMARY.md` - How it works

Enjoy your new video marketing! 🎬✨
