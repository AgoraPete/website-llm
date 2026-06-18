# Deployment Guide

## Overview

The app is a static site with a pre-bundled 460MB language model. Unlike typical web apps, it includes binary files that must be served correctly.

## What Gets Deployed

```
public/
├── index.html                       # Main entry point
├── service-worker.js                # PWA offline support
├── manifest.json                    # PWA metadata
├── css/style.css                    # Styling
├── js/                              # Application code
│   ├── app.js
│   ├── model-manager.js
│   ├── vector-store.js
│   ├── rag-pipeline.js
│   ├── ui-manager.js
│   └── corpus-loader.js
├── data/
│   └── corpus.json                 # Document corpus
└── models/                          # ⭐ CRITICAL: Include this entire directory
    ├── config.json
    ├── generation_config.json
    ├── tokenizer.json
    ├── tokenizer_config.json
    └── onnx/
        └── decoder_model_merged_quantized.onnx (460MB)
```

## Deployment Checklist

- [ ] Include `public/models/` directory in deployment
- [ ] Ensure HTTPS is enabled (required for Service Workers/PWA)
- [ ] Set MIME type for `.onnx` files to `application/octet-stream`
- [ ] Configure server to serve `.json` files with `Content-Type: application/json`
- [ ] Enable compression (gzip) for `.json` and `.js` files
- [ ] Configure CORS if API calls needed (none needed for this app)

## Hosting Providers

### GitHub Pages
```bash
# Build
npm run build

# Deploy (requires gh cli)
gh repo deploy --dir public
```

**Note**: GitHub has 100MB file limits for individual files. The 460MB ONNX file exceeds this.
**Solution**: Use GitHub Releases or external storage for the models directory.

### Netlify
```bash
# 1. Connect repository
# 2. Set build command: (leave empty, already built)
# 3. Set publish directory: public
# 4. Deploy
```

**Note**: Netlify has a 100GB per month egress limit. Model downloads count against this.
**Cost**: ~$46/month for 100GB egress (model is 460MB, ~215 downloads per month)

### Vercel
Similar to Netlify, excellent support for static files.

```bash
# 1. Install Vercel CLI
npm i -g vercel

# 2. Deploy
vercel --prod
```

### AWS S3 + CloudFront
Best for large binary files.

```bash
# 1. Create S3 bucket
aws s3 mb s3://energy-qa-prod

# 2. Upload files
aws s3 sync public/ s3://energy-qa-prod/ \
  --delete \
  --cache-control "public, max-age=31536000" \
  --exclude "*.html" \
  --exclude "service-worker.js"

# 3. Upload HTML and service-worker with shorter cache
aws s3 sync public/ s3://energy-qa-prod/ \
  --delete \
  --cache-control "public, max-age=3600" \
  --include "*.html" \
  --include "service-worker.js"

# 4. Create CloudFront distribution
```

**Cost**: ~$20-50/month depending on traffic

### Self-Hosted / VPS
Any server that can serve static files works.

```bash
# Copy files to server
scp -r public/* user@your-server:/var/www/app/

# Configure HTTPS (Let's Encrypt)
certbot certonly -d your-domain.com

# Configure nginx
```

## Large File Handling

The 460MB ONNX model file requires special consideration:

### Option 1: Compress During Build
```bash
# In build script
gzip -9 public/models/onnx/decoder_model_merged_quantized.onnx
# Compresses to ~150MB, but adds decompression overhead
```

### Option 2: Store on CDN
Keep model on separate CDN, reference in code:
```javascript
env.modelCacheDir = 'https://cdn.example.com/models';
```

### Option 3: Lazy Download for First User
Download only after user confirms (not recommended, bad UX).

### Option 4: Serve from Cloud Storage
Use AWS CloudFront, Azure CDN, Cloudflare, or similar.

## MIME Types Configuration

Ensure your server serves correct content types:

```apache
# .htaccess (Apache)
AddType application/octet-stream .onnx
AddType application/json .json
AddType text/javascript .js
AddEncoding gzip .json .js
```

```nginx
# nginx.conf
types {
    application/octet-stream onnx;
    application/json json;
    text/javascript js;
}

gzip on;
gzip_types application/json text/javascript;
gzip_vary on;
```

## Caching Strategy

```
index.html          → Cache: 1 hour (HTML changes frequently)
service-worker.js   → Cache: 1 hour (controls caching)
css/*.css           → Cache: 1 year (content-hashed in future)
js/*.js             → Cache: 1 year (content-hashed in future)
models/onnx/*.onnx  → Cache: permanent (never changes)
data/corpus.json    → Cache: 1 day (may be updated)
```

## Environment Variables (Optional)

For production, you might set:

```javascript
// env.js (not included by default)
window.APP_CONFIG = {
  MODEL_CACHE_DIR: '/models',
  API_BASE_URL: 'https://your-domain.com',
  ENABLE_ANALYTICS: true
};
```

## Performance Optimization

### 1. Compress Static Assets
```bash
gzip -9k public/js/*.js
gzip -9k public/css/*.css
gzip -9k public/data/*.json
```

### 2. Use a CDN
Distribute model from multiple locations for faster downloads.

### 3. HTTP/2 Server Push
Push model files to clients before they request them.

### 4. Service Worker Updates
Service Worker caches model on first load, subsequent users get instant access.

## Security Considerations

1. **HTTPS Required**: PWA needs HTTPS
   ```
   ✓ Required for Service Workers
   ✓ Required for offline support
   ✓ Recommended for all modern web apps
   ```

2. **CORS Headers**: Not needed (all requests are same-origin)

3. **CSP (Content Security Policy)**: Keep permissive for transformers.js
   ```
   script-src 'self' https://cdn.jsdelivr.net
   ```

4. **HSTS**: Enable in production
   ```
   Strict-Transport-Security: max-age=31536000; includeSubDomains
   ```

## Monitoring & Updates

### Check Deployment
```bash
# Verify model loads
curl https://your-domain.com/models/config.json

# Check service worker
curl https://your-domain.com/service-worker.js

# Test offline functionality
# In browser DevTools: Network tab → Offline checkbox
```

### Update Corpus
To update corpus without redeploying:
1. Update `public/data/corpus.json`
2. Deploy only that file
3. Service Worker will cache new version

### Update Model
To use a different model version:
1. Download new model files
2. Replace `public/models/` directory
3. Update `modelId` in `public/js/model-manager.js`
4. Deploy

## Troubleshooting

### "Model download takes forever"
- Check bandwidth throttling in DevTools
- Verify ONNX file is being served as `application/octet-stream`
- Consider CDN or compression

### "Model loads but inference fails"
- Check browser console for errors
- Verify model files are complete (not truncated)
- Check file permissions on server

### "Service Worker not working"
- HTTPS must be enabled
- Service Worker must be served from root
- Check browser console for registration errors

### "Large initial load"
- First load downloads 460MB model
- Subsequent users hit Service Worker cache
- Consider showing progress bar or promo

## Example: Netlify Deploy

1. Connect GitHub repository to Netlify
2. Build settings:
   - Build command: `(empty - already built)`
   - Publish directory: `public`
3. Environment variables: (none needed)
4. Deploy

**Result**: App is live at `https://your-app-name.netlify.app`

## Example: AWS S3 + CloudFront

See AWS S3 section above for detailed commands.

**Result**: App is live at CloudFront distribution domain

## Cost Estimate (Monthly)

| Provider | Cost | Notes |
|----------|------|-------|
| GitHub Pages | Free | File size limits may be issue |
| Netlify | $20-50 | Based on egress |
| Vercel | $20-100 | Per-request pricing |
| AWS S3+CF | $20-50 | Storage + egress + CDN |
| Self-hosted | $5-20 | Cheap but requires management |

Costs assume moderate traffic (1000+ unique users/month).

## Summary

Key points for deployment:

1. ✅ Include the `public/models/` directory (460MB)
2. ✅ Enable HTTPS (required for PWA)
3. ✅ Serve `.onnx` files as `application/octet-stream`
4. ✅ Enable gzip compression for text files
5. ✅ Use a CDN for model distribution (optional but recommended)
6. ✅ Test offline functionality after deployment
7. ✅ Monitor initial load time and user experience

The app is production-ready and can be deployed to any static hosting provider.
