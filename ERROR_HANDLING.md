# Error Handling & Diagnostics Implementation

## What Was Added

### 1. Comprehensive Error Handling in Model Manager

**File**: `public/js/model-manager.js`

**Features**:
- ✅ Detailed logging at each initialization step
- ✅ File existence verification before loading
- ✅ Human-readable file sizes in console
- ✅ Diagnostic information on failure
- ✅ Troubleshooting suggestions in console
- ✅ Stack trace logging for debugging

**Example Console Output**:
```
📦 Loading model: Xenova/Qwen1.5-0.5B-Chat
   Source: Local files from /models
   Expected files:
     - /models/onnx/decoder_model_merged_quantized.onnx (460MB)
     - /models/tokenizer.json (6.8MB)
     - /models/config.json
   ✓ /models/config.json (677 B)
   ✓ /models/tokenizer.json (6.8 MB)
   ✓ /models/onnx/decoder_model_merged_quantized.onnx (460 MB)
⏳ Initializing Transformers.js...
   Loading: 100%
✅ Model loaded successfully in 8.23s
   Ready for inference
```

### 2. Enhanced UI Error Display

**File**: `public/js/ui-manager.js`

**Features**:
- ✅ `showError()` - Displays errors with console reference
- ✅ `showInitializationError()` - Full-page error with troubleshooting
- ✅ Better visibility (2-minute timeout, not 5 seconds)
- ✅ Styled with clear visual hierarchy
- ✅ Actionable suggestions

**Example Error Message**:
```
❌ Error
Failed to initialize: Model file not found: /models/config.json

Check browser console (F12) for details
```

### 3. Diagnostics Tool

**File**: `public/js/diagnostics.js`

**Provides System Check**:
```javascript
window.runDiagnostics()
```

Checks:
- ✅ Browser user agent and online status
- ✅ HTTPS status (required for Service Workers)
- ✅ Service Worker registration status
- ✅ IndexedDB support and databases
- ✅ Model files (HEAD request to verify accessible)
- ✅ Corpus file status and size
- ✅ Memory usage

**Example Output**:
```
============================================================
🔍 DIAGNOSTICS: System Check
============================================================

📱 Browser Information:
   User Agent: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36...
   Online: Yes

🔒 Security:
   HTTPS: No ⚠
   Origin: http://localhost:8080

⚙️ Service Worker:
   Supported: Yes ✓
   Registered: Yes ✓
     [0] http://localhost:8080/

💾 Storage:
   IndexedDB: Supported ✓
   Databases: 1
     - RAG_DB

📦 Model Files:
   ✓ config.json (677 B)
   ✓ generation_config.json (179 B)
   ✓ tokenizer.json (6.8 MB)
   ✓ tokenizer_config.json (1.2 KB)
   ✓ onnx/decoder_model_merged_quantized.onnx (460 MB)

📚 Corpus:
   ✓ Corpus loaded
     Documents: 18
     File size: 400 KB

⚡ Performance:
   Used Memory: 234.5MB / 2048MB

============================================================
✓ Diagnostics complete
============================================================
```

### 4. Better Initialization Logging

**File**: `public/js/app.js`

**Improvements**:
- ✅ Timestamp of initialization
- ✅ Origin/URL being loaded
- ✅ Tip about diagnostics command
- ✅ Structured error catching with stack traces
- ✅ Better error messages to UI

**Example Startup Message**:
```
============================================================
🚀 Energy Transition Q&A - Initialization
============================================================

📍 Loading from: http://localhost:8080
⏰ Time: 3:28:45 PM

ℹ️  Tip: Type window.runDiagnostics() in console for system check

📦 Loading model from local cache: Xenova/Qwen1.5-0.5B-Chat
   Source: Local files from /models
   [... continues with detailed logging ...]
```

### 5. Local Model Setup

**Directory**: `./models/`

- ✅ 467MB complete model bundled locally
- ✅ No remote CDN downloads
- ✅ All files verified and accessible
- ✅ Ready for local development

## Error Messages Explained

### Model Loading Errors

**"Model file not found"**
```
Solution:
1. Ensure ./models/ directory exists in project root
2. Copy model files: cp -r public/models/* models/
3. Verify: ls -lh models/onnx/decoder_model_merged_quantized.onnx
```

**"HTTP 404: /models/config.json"**
```
Solution:
1. Check server is running from correct directory
2. Verify ./models/ path is accessible
3. Use npm run dev (handles paths correctly)
```

**"Model loaded but inference fails"**
```
Solution:
1. Check browser console for actual error
2. Verify all model files downloaded completely
3. Check memory: window.runDiagnostics()
```

### System Errors

**"Service Worker not registering"**
```
Solution:
1. HTTPS required (localhost OK for development)
2. Check browser console for SW errors
3. Clear browser cache and reload
```

**"IndexedDB quota exceeded"**
```
Solution:
1. Check storage: window.runDiagnostics()
2. Clear IndexedDB: 
   indexedDB.deleteDatabase('RAG_DB')
3. Reload page
```

## How to Use Error Information

### For Users

1. **See Error in App**: Look for red error messages
2. **Check Console**: Press F12 → Console tab
3. **Run Diagnostics**: `window.runDiagnostics()` in console
4. **Share Info**: Copy diagnostics output when reporting issues

### For Developers

1. **Enable Verbose Mode**: `localStorage.setItem('enableDiagnostics', 'true')`
2. **Check Network Tab**: Verify model files download
3. **Monitor Memory**: `window.runDiagnostics()` shows usage
4. **Inspect Service Worker**: DevTools → Application → Service Workers

## Testing Error Handling

### Simulate Missing Model Files
```bash
# Rename model directory temporarily
mv models models.bak

# Load app - should show clear error with solutions
npm run dev

# Restore
mv models.bak models
```

### Simulate Offline
```
DevTools → Network → Offline checkbox
Reload page - should show cached content or offline error
```

### Check Memory Issues
```javascript
// In console
window.runDiagnostics()  // Shows memory usage
// Look for used vs. quota ratio
```

## Files Modified for Error Handling

1. **public/js/model-manager.js**
   - Added file verification
   - Detailed logging
   - Error diagnostics

2. **public/js/ui-manager.js**
   - Better error display
   - Troubleshooting hints
   - Longer visibility

3. **public/js/app.js**
   - Better error catching
   - Stack trace logging
   - Initialization tips

4. **public/js/diagnostics.js** (NEW)
   - Complete system check
   - File verification
   - Memory monitoring

5. **TROUBLESHOOTING.md** (NEW)
   - Comprehensive guide
   - Common issues
   - Solutions

6. **ERROR_HANDLING.md** (NEW)
   - This document

## Benefits

✅ **Clear Error Messages**: Users know what's wrong  
✅ **No Silent Failures**: All errors logged to console  
✅ **Diagnostics Available**: Users can self-diagnose  
✅ **Transparent Logging**: See exactly what's happening  
✅ **Helpful Suggestions**: Console tells how to fix  
✅ **Better UX**: Errors are visible and actionable  

## Example: Complete Error Flow

**User loads app but models missing:**

1. **UI Shows**: "Failed to initialize: Model file not found: /models/config.json"
2. **Console Shows**: Detailed error with file paths being checked
3. **User Types**: `window.runDiagnostics()`
4. **Diagnostics Shows**: ✗ /models/config.json - not found
5. **User Sees**: Clear solution in TROUBLESHOOTING.md
6. **Fix**: Copy model files to `./models/`
7. **Retry**: Reload page, everything works

## Going Forward

All errors should include:
1. What failed (clear message)
2. Why it failed (diagnostic info)
3. How to fix it (actionable steps)
4. Where to get help (documentation links)

This makes debugging much easier for both users and developers.
