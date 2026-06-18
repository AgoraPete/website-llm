# Troubleshooting Guide

## Quick Diagnostics

Open browser console (F12 → Console tab) and run:

```javascript
window.runDiagnostics()
```

This will check:
- Browser compatibility
- HTTPS status
- Service Worker registration
- Model file availability
- Corpus file status
- Memory usage

## Common Issues & Solutions

### 1. "Model files not found" or "Failed to load model"

**Symptoms**:
- Console error: `Model file not found: /models/...`
- App shows error message
- Console shows ❌ with detailed error

**Causes**:
- Model directory doesn't exist in project
- Files not copied properly
- Wrong file path

**Solutions**:
```bash
# Check if models directory exists
ls -lah /home/peter/Projects/website-llm/models/

# If not, copy them
cd /home/peter/Projects/website-llm
mkdir -p models
cp -r public/models/* models/

# Verify files
ls -lah models/
du -sh models/
```

### 2. "Cannot find module or the module is not a function"

**Symptoms**:
- Console error about Transformers.js
- App doesn't load

**Causes**:
- Transformers.js CDN is down
- Network issue
- Browser doesn't support ES modules

**Solutions**:
- Check internet connection
- Try a different browser
- Clear browser cache (Ctrl+Shift+Del)
- Check if CDN is accessible: https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2

### 3. "Model loads but inference is slow"

**Symptoms**:
- Takes >5 seconds per query
- Especially first query after load

**Causes**:
- Model still loading
- CPU throttling
- Large context in retrieval

**Solutions**:
- Wait for full model load (shows progress in console)
- Check DevTools Performance tab
- Close other CPU-intensive apps
- Check browser DevTools Throttling (should be "No throttling")

### 4. "Service Worker not registering"

**Symptoms**:
- Console warning about Service Worker
- Offline functionality not working
- No PWA install button

**Causes**:
- Not using HTTPS (required)
- Service Worker has errors
- Browser not supported (old versions)

**Solutions**:
```bash
# Check if using HTTPS
echo "Current URL: $(window.location.href)"

# For development, localhost is OK
# For production, MUST use HTTPS

# Check service worker errors
# DevTools → Application → Service Workers
```

### 5. "IndexedDB quota exceeded" or storage errors

**Symptoms**:
- Console error about storage
- Corpus won't load

**Causes**:
- Browser storage quota full
- Permission denied
- Private browsing mode

**Solutions**:
```javascript
// Check storage
navigator.storage.estimate().then(est => {
  console.log(`Used: ${(est.usage/1e9).toFixed(2)}GB / ${(est.quota/1e9).toFixed(2)}GB`);
});

// Clear storage
indexedDB.databases().then(dbs => {
  dbs.forEach(db => indexedDB.deleteDatabase(db.name));
});
```

## Development Setup Issues

### Models directory missing

**Problem**: App says "Loading model from /models/" but nothing loads

**Solution**:
```bash
cd /home/peter/Projects/website-llm

# Create models directory
mkdir -p models

# Copy model files
cp -r public/models/* models/

# Verify
ls -lh models/onnx/decoder_model_merged_quantized.onnx
```

### Server returns 404 for model files

**Problem**: Network tab shows failed requests for `/models/*`

**Solutions**:

For http-server:
```bash
# Restart server from correct directory
cd /home/peter/Projects/website-llm
npm run dev

# Verify it's running on correct port
# Should see: "Hit CTRL-C to stop the server"
```

For custom server:
```nginx
# nginx.conf - Ensure static files are served
location /models {
    alias /path/to/project/models;
    expires 30d;
    add_header Cache-Control "public, immutable";
}
```

### MIME type issues with .onnx files

**Problem**: Model loads but fails during inference

**Solution**: Configure server to serve .onnx as binary:

```apache
# .htaccess
AddType application/octet-stream .onnx
```

```nginx
# nginx.conf
types {
    application/octet-stream onnx;
}
```

## Debugging Tips

### Enable verbose logging

```javascript
// In browser console
localStorage.setItem('enableDiagnostics', 'true');
location.reload();

// Run diagnostics on every page load
```

### Check network requests

DevTools → Network tab → Filter by `/models`:
- All .onnx, .json files should be downloaded
- Status should be 200 (OK)
- Size should match expected size

### Monitor memory usage

```javascript
// In browser console
setInterval(() => {
  if (performance.memory) {
    const used = (performance.memory.usedJSHeapSize / 1048576).toFixed(1);
    const limit = (performance.memory.jsHeapSizeLimit / 1048576).toFixed(1);
    console.log(`Memory: ${used}MB / ${limit}MB`);
  }
}, 1000);
```

### Check IndexedDB contents

DevTools → Application → IndexedDB → Expand to see stored data

### Test model inference directly

```javascript
// In browser console (after model loads)
const result = await window.modelManager.generate("Test prompt");
console.log(result);
```

## Browser Compatibility

| Feature | Chrome | Firefox | Safari | Edge |
|---------|--------|---------|--------|------|
| ES Modules | ✓ | ✓ | ✓ | ✓ |
| Service Worker | ✓ | ✓ | ✓ | ✓ |
| IndexedDB | ✓ | ✓ | ✓ | ✓ |
| Transformers.js | ✓ | ✓ | ✓ | ✓ |
| HTTPS Required* | Yes | Yes | Yes | Yes |

\* For Service Workers (PWA functionality)

## Common Console Errors & Meanings

### "Failed to fetch"
- Network error
- File not found (404)
- CORS issue (unlikely for same-origin)
- Check Network tab for which request failed

### "TypeError: Cannot read properties of undefined"
- Module import failed
- Model not loaded yet
- Missing method

### "QuotaExceededError"
- Browser storage full
- IndexedDB quota exceeded
- Try clearing cache

### "SecurityError: Blocked by CORS policy"
- Cross-origin request issue
- Unlikely for local files
- Check if running on localhost or HTTPS

## Performance Optimization

### Slow model loading?
```bash
# Make sure models are local, not being downloaded
npm run dev
# Check console: should see "Loading from /models/"
# NOT downloading from CDN
```

### Slow inference?
```javascript
// Profile inference
console.time('inference');
const result = await modelManager.generate(query);
console.timeEnd('inference');
```

## Still Having Issues?

1. **Check console carefully** - All errors are logged with detailed messages
2. **Run diagnostics** - Type `window.runDiagnostics()` in console
3. **Check file structure** - Verify `/models/` directory exists with all files
4. **Review RUNNING.md** - Has development setup instructions
5. **Check DEPLOYMENT.md** - If deploying to production

## Report An Issue

When reporting a problem, include:

```javascript
// Console output from:
window.runDiagnostics()

// Browser info:
navigator.userAgent

// Network requests (from DevTools):
// Screenshot or list of failed requests
```

## Quick Setup Checklist

- [ ] Model files copied to `./models/` directory
- [ ] `npm run dev` running without errors
- [ ] Browser opens to http://localhost:8080
- [ ] Console shows "Loading from /models/" (not CDN)
- [ ] Model loads in 5-10 seconds
- [ ] Status shows "✓ Model ready (local)"
- [ ] Can type query and get response
- [ ] Offline mode works (try toggling DevTools offline)

If all boxes pass, everything is working correctly!
