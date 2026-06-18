# Running the MVP

## Quick Start

### Prerequisites
- Node.js 14+ installed
- Modern browser with Service Worker support (Chrome, Firefox, Safari, Edge)

### Installation

```bash
cd /home/peter/Projects/website-llm
npm install
```

### Development Server

```bash
npm run dev
```

This starts an HTTP server on `http://localhost:8080`

Open your browser and navigate to:
```
http://localhost:8080
```

## Model Setup

The app comes with a pre-bundled local copy of the Qwen1.5-0.5B-Chat model:

**Location**: `public/models/`
**Size**: 460MB total
**No remote downloads**: Model loads from local `/models/` directory

The model files are:
- `onnx/decoder_model_merged_quantized.onnx` (460MB)
- `tokenizer.json` (6.8MB)
- `config.json` + other metadata

## First Load

**Initial Load Time**: 5-10 seconds (loading from local disk)

The first time you load the app, it will:
1. Load the Qwen model from `/models/` (local, not downloaded)
2. Load the corpus data from `/data/corpus.json`
3. Initialize the vector store
4. Display "Model ready" status

Subsequent loads will be 1-2 seconds since everything is cached by the browser and Service Worker.

## Features

### Query Processing

1. **Type a question** about energy transition
2. **System will**:
   - Classify the request (safe/refuse)
   - Rewrite for better retrieval
   - Search the corpus
   - Synthesize a grounded answer
   - Show citations

### Citation System

- Click `[1]`, `[2]` numbers in answers to view sources
- Source drawer shows title, source, date, and snippet
- All answers must cite evidence (no hallucination)

### Safety Features

- Harmful requests are refused with suggestions
- Unsupported questions show "insufficient evidence"
- All responses include confidence levels

## Example Queries

```
"How do solar panels work?"
"What is wind energy?"
"Tell me about geothermal energy"
"What are renewable energy policies?"
"How can buildings be more energy efficient?"
```

## Offline Usage

After the first load, the app works **completely offline**:

1. Model is cached in browser
2. Corpus is stored in IndexedDB
3. No network calls needed
4. Add to home screen to install as PWA

### Install as PWA

1. On browser address bar, look for "Install" button
2. Or: Menu > "Install app" or "Add to Home Screen"
3. App appears as standalone app on home/app screen
4. Works fully offline after installation

## Project Structure

```
website-llm/
├── public/
│   ├── index.html              # Main app page
│   ├── service-worker.js       # Offline caching
│   ├── manifest.json           # PWA manifest
│   ├── css/
│   │   └── style.css          # Styling
│   ├── js/
│   │   ├── app.js             # Main application
│   │   ├── model-manager.js   # LLM inference
│   │   ├── vector-store.js    # Semantic search
│   │   ├── rag-pipeline.js    # Full RAG orchestration
│   │   ├── ui-manager.js      # UI interactions
│   │   └── corpus-loader.js   # Corpus management
│   └── data/
│       └── corpus.json         # Document corpus
├── tests/
│   └── test.js                # Unit tests
├── package.json               # NPM configuration
└── RUNNING.md                 # This file
```

## Architecture

### Inference Pipeline

```
Query → Classify → Rewrite → Retrieve → Synthesize → Answer
         ↓         ↓         ↓         ↓           ↓
      Safe?   Better    Top-5      Grounded  With
      terms?  terms?   Docs       Answer    Sources
```

### Technologies

- **Model**: Qwen1.5-0.5B-Chat (via Transformers.js)
- **Runtime**: ONNX (no WebGPU needed)
- **Search**: Simple TF-IDF based vector search
- **Storage**: IndexedDB for persistence
- **Caching**: Service Worker for offline support
- **UI**: Vanilla JS + CSS (no frameworks)

## Model Loading Progress

### Progress Tracking During Startup

When you first load the app, the model files (460MB) need to be loaded from the local `/models/` directory. The app now shows detailed progress:

#### In the Status Bar

The header displays real-time progress:
```
[████░░░░░░░░░░░░░░░░] 20% (90MB / 468.9MB)
File: decoder_model_merged_quantized.onnx
```

#### In the Browser Console (F12)

You'll see detailed logs:
```
📥 Loading model files with progress tracking...
   Total size: 468.9MB
   Files to load: 5

📥 Loading: 0% (0.0MB/468.9MB)
   ✓ config.json (0.677MB)
   ✓ generation_config.json (0.179MB)
   ✓ tokenizer.json (6.8MB)
   ✓ tokenizer_config.json (1.2MB)
📥 Loading: 25% (117MB/468.9MB) - decoder_model_merged_quantized.onnx
📥 Loading: 50% (234.5MB/468.9MB)
📥 Loading: 75% (351.7MB/468.9MB)
✓ All model files loaded (468.9MB)
```

### Expected Load Times

On first visit:
- **5-10 seconds** on local development server
- **15-30 seconds** on remote server (network latency)
- **<1 second** on subsequent visits (cached by browser)

The progress bar updates every 10% of completion to show the current file being loaded.

## Debugging

### Browser Console

Open DevTools (F12 or Cmd+Option+I) to see logs:

```
============================================================
🚀 Energy Transition Q&A - Initialization
============================================================

📍 Loading from: http://localhost:8080
⏰ Time: 14:32:45

ℹ️  Tip: Type window.runDiagnostics() in console for system check

📥 Loading model files with progress tracking...
   Total size: 468.9MB
   Files to load: 5

📥 Loading: 10% (46.89MB/468.9MB) - tokenizer.json
📦 Initializing vector store...
✓ Vector store initialized
Loading corpus from /data/corpus.json...
✓ Corpus loaded (18 documents)
✓ Model ready - no remote downloads

System ready for queries
```

### Common Issues

**Issue**: "Model failed to load"
- Solution: Check browser console for errors, try refreshing

**Issue**: "No documents retrieved"
- Solution: Try different keywords, corpus may need expansion

**Issue**: "Takes >10 seconds per query"
- Solution: First query is slower due to model initialization, subsequent queries are faster

**Issue**: Offline mode not working
- Solution: App needs to be installed as PWA first, or served over HTTPS

## Performance

### Expected Timings

| Operation | Time | Notes |
|-----------|------|-------|
| Model load (first visit) | 5-30s | Depends on server location. Shows progress bar. |
| Model load (cached) | <1s | Loaded from browser cache |
| Query classification | 100-200ms | Safety check |
| Query rewriting | 200-300ms | Optimization for search |
| Corpus retrieval | 50-100ms | Vector search |
| Answer synthesis | 300-500ms | Generating response with citations |
| **Total per query** | **~1-2s** | After initial model load |

On slower mobile devices, add 50% to these times.

### Progress Bar Details

The status bar shows:
- **Overall progress percentage** (0-100%)
- **Bytes loaded / total bytes** (e.g., 234.5MB / 468.9MB)
- **Current file being loaded** (e.g., decoder_model_merged_quantized.onnx)

Progress updates appear every 10% completion to avoid excessive UI updates.

## Testing

### Run Unit Tests

```bash
npm test
```

Tests validate:
- Vector store search ranking
- Query tokenization
- Corpus loading
- Citation extraction
- Confidence calculation

All tests should pass before deploying.

## Extending

### Add More Documents

Edit `public/data/corpus.json`:

```json
{
  "id": "unique-id",
  "title": "Document Title",
  "content": "The document content...",
  "source": "Source Name",
  "date": "2024-03-20",
  "authority": "official",
  "synthetic": false,
  "url": "https://optional-source-url.com"
}
```

### Adjust Model Parameters

In `public/js/model-manager.js`, adjust:
- `temperature`: Lower (0.1-0.3) = more deterministic
- `maxLength`: Increase for longer answers
- `topP`: Lower = more focused on likely tokens

### Modify Retrieval Behavior

In `public/js/rag-pipeline.js`:
- `retrievalTopK`: Number of documents to retrieve
- `minRelevanceScore`: Threshold for using documents
- Adjust scoring in `vector-store.js`

## Deployment

### Static Hosting

The app is a static site - can be deployed to:
- GitHub Pages
- Netlify
- Vercel
- AWS S3 + CloudFront
- Any static hosting that supports large files

Upload the `public/` directory including:
- All HTML, CSS, JS files
- `/data/corpus.json`
- `/models/` (the 460MB model directory)

**Important**: The `public/models/` directory must be included in deployment. It's excluded from git (see `.gitignore`) but required at runtime.

### HTTPS Required for PWA

Service Workers require HTTPS (except for localhost).

### CDN Caching

Transformers.js library is loaded from CDN - no changes needed. Model and corpus are downloaded once per browser.

## Troubleshooting

### Model Won't Load

Check:
1. Browser DevTools for network errors
2. Browser supports Transformers.js (check console)
3. Disk space available for 460MB
4. Try a different browser

### Slow Queries

Check:
1. Is first query? (model initialization is slow)
2. CPU usage in Task Manager
3. Browser is not throttled (DevTools settings)
4. Corpus is loaded (check DevTools > Application > IndexedDB)

### Wrong Answers

Check:
1. Corpus has relevant documents (search manually)
2. Documents are being retrieved (check console)
3. Model parameters aren't overfitted to specific prompts
4. Increase `temperature` for more diversity

## Next Steps

### Phase 2: Production Readiness

- [ ] Real corpus instead of sample
- [ ] Performance optimization
- [ ] Mobile testing
- [ ] Accessibility audit
- [ ] Visual polish

### Phase 3: Advanced Features

- [ ] Conversation history
- [ ] Corpus management UI
- [ ] Custom model fine-tuning
- [ ] Multi-language support
- [ ] Advanced search filters

## Support

For issues or questions:
1. Check browser console for error messages
2. Review BENCHMARK_RESULTS.md for system requirements
3. Check MODEL_SELECTION_FINAL.md for technical details
4. Review RAG_WebGPU_PRD.md for project context

---

**Status**: MVP Complete  
**Date**: 2026-06-17  
**Ready for**: User testing and corpus expansion
