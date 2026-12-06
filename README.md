# The Wardrobe - Digital Closet

A Flask web app to digitize your wardrobe: upload clothing photos, tag them, generate outfits, save looks, chat with an AI stylist, and try clothes on virtually.

## Features

| Feature | What it does | Cost |
|---|---|---|
| My Closet / Add Item | Upload and tag clothes (category, vibe, weather, color) | Free |
| Generate Outfit | Random outfits filtered by vibe and weather | Free |
| Saved Looks | Save and manage favourite outfits | Free |
| AI Stylist | Chat for outfit advice (Groq API) | Free tier available |
| Virtual Try-On | Put a garment on your photo (Replicate IDM-VTON + imgbb) | **Paid (see below)** |

## Important: Virtual Try-On needs a paid API

The Virtual Try-On feature uses [Replicate](https://replicate.com) to run the IDM-VTON model. **Replicate is pay-per-use**, at roughly $0.02-0.03 per try-on at the time of writing, and you need billing set up on your Replicate account. Without it, the try-on tab will return an error. All other features work without it.

Images are uploaded to [imgbb](https://imgbb.com) (free API key) so Replicate receives short URLs.

## Setup

1. Clone the repo and install dependencies:
   ```
   pip install -r requirements.txt
   ```
2. Copy `.env.example` to `.env` and add your keys:
   - `GROQ_API_KEY` from [console.groq.com](https://console.groq.com) (AI Stylist)
   - `REPLICATE_API_TOKEN` from [replicate.com](https://replicate.com) (Try-On, paid)
   - `IMGBB_API_KEY` from [api.imgbb.com](https://api.imgbb.com) (Try-On image hosting)
3. Run:
   ```
   python app.py
   ```
4. Open https://digital-closet-app.onrender.com/

The SQLite database (`closet.db`) is created automatically on first run.

## Tech stack

Flask, SQLite, vanilla JavaScript, Groq (LLM), Replicate (IDM-VTON), imgbb.

## Notes

- Never commit your `.env` file or `closet.db` (both are in `.gitignore`).
- Uploaded clothing images are stored in the database as base64.
