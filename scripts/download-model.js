/**
 * Download Model Script
 * Downloads Qwen1.5-0.5B model files from HuggingFace and caches locally
 * 
 * Usage: node scripts/download-model.js
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

// Model configuration
const MODEL_ID = 'Xenova/Qwen1.5-0.5B-Chat';
const MODEL_CACHE_DIR = path.join(__dirname, '..', 'public', 'models');
const HF_CACHE_DIR = path.join(require('os').homedir(), '.cache', 'huggingface', 'hub');

// Files to download for ONNX model
const MODEL_FILES = [
    'onnx/decoder_model_merged_quantized.onnx',
    'tokenizer.json',
    'config.json',
    'generation_config.json',
    'tokenizer_config.json'
];

const BASE_URL = 'https://huggingface.co/';
const RESOLVE_URL = `${BASE_URL}${MODEL_ID}/resolve/main/`;

/**
 * Download a file from URL
 */
function downloadFile(url, outputPath, redirects = 0) {
    return new Promise((resolve, reject) => {
        // Create directory if needed
        const dir = path.dirname(outputPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }

        const protocol = url.startsWith('https') ? https : http;
        
        console.log(`  Downloading: ${path.basename(outputPath)}`);
        const startTime = Date.now();
        let downloadedSize = 0;

        const file = fs.createWriteStream(outputPath);
        
        protocol.get(url, { timeout: 30000 }, (response) => {
            if ([301, 302, 303, 307, 308].includes(response.statusCode)) {
                // Follow redirect
                if (redirects > 5) {
                    reject(new Error(`Too many redirects for ${url}`));
                    return;
                }
                file.close();
                fs.unlink(outputPath, () => {});
                console.log(`    Redirecting...`);
                downloadFile(response.headers.location, outputPath, redirects + 1)
                    .then(resolve)
                    .catch(reject);
                return;
            }

            if (response.statusCode !== 200) {
                reject(new Error(`HTTP ${response.statusCode}: ${url}`));
                return;
            }

            const totalSize = parseInt(response.headers['content-length'], 10);
            let lastReport = 0;

            response.on('data', (chunk) => {
                downloadedSize += chunk.length;
                
                // Report progress every 5MB
                if (downloadedSize - lastReport > 5 * 1024 * 1024) {
                    const percent = ((downloadedSize / totalSize) * 100).toFixed(1);
                    const mb = (downloadedSize / 1024 / 1024).toFixed(1);
                    const totalMb = (totalSize / 1024 / 1024).toFixed(1);
                    process.stdout.write(`\r    Progress: ${mb}MB / ${totalMb}MB (${percent}%)`);
                    lastReport = downloadedSize;
                }
            });

            response.pipe(file);

            file.on('finish', () => {
                file.close();
                const duration = ((Date.now() - startTime) / 1000).toFixed(1);
                const sizeMb = (downloadedSize / 1024 / 1024).toFixed(1);
                console.log(`\r    ✓ Downloaded ${sizeMb}MB in ${duration}s`);
                resolve();
            });

        }).on('error', (err) => {
            fs.unlink(outputPath, () => {}); // Delete incomplete file
            reject(err);
        });

        file.on('error', (err) => {
            fs.unlink(outputPath, () => {}); // Delete incomplete file
            reject(err);
        });
    });
}

/**
 * Check if file already exists
 */
function fileExists(filePath) {
    return fs.existsSync(filePath) && fs.statSync(filePath).size > 0;
}

/**
 * Main download function
 */
async function downloadModel() {
    console.log('🤖 Downloading Qwen1.5-0.5B Model\n');
    console.log(`Model ID: ${MODEL_ID}`);
    console.log(`Cache dir: ${MODEL_CACHE_DIR}\n`);

    try {
        let alreadyExists = 0;
        let downloaded = 0;

        for (const file of MODEL_FILES) {
            const filePath = path.join(MODEL_CACHE_DIR, file);
            
            if (fileExists(filePath)) {
                console.log(`  ✓ Already cached: ${path.basename(file)}`);
                alreadyExists++;
            } else {
                const url = RESOLVE_URL + file;
                await downloadFile(url, filePath);
                downloaded++;
            }
        }

        console.log(`\n✅ Model download complete!`);
        console.log(`   Cached: ${alreadyExists} files`);
        console.log(`   Downloaded: ${downloaded} files`);
        console.log(`   Location: ${MODEL_CACHE_DIR}\n`);

        // Calculate total size
        let totalSize = 0;
        for (const file of MODEL_FILES) {
            const filePath = path.join(MODEL_CACHE_DIR, file);
            if (fileExists(filePath)) {
                totalSize += fs.statSync(filePath).size;
            }
        }
        console.log(`📦 Total size: ${(totalSize / 1024 / 1024).toFixed(1)}MB\n`);

        console.log('🎯 Next steps:');
        console.log('   npm run dev');
        console.log('   Open http://localhost:8080\n');

    } catch (error) {
        console.error('❌ Download failed:', error.message);
        process.exit(1);
    }
}

// Run download
downloadModel();
