/**
 * Model Loader with Progress Tracking
 * Downloads and tracks model file loading progress
 */

export class ModelLoader {
    constructor(modelPath = '/models') {
        this.modelPath = modelPath;
        // Files are organized in /models/Xenova/Qwen1.5-0.5B-Chat/ directory
        const modelDir = 'Xenova/Qwen1.5-0.5B-Chat';
        this.files = [
            { name: 'config.json', path: `${modelDir}/config.json`, size: 0.677 },
            { name: 'generation_config.json', path: `${modelDir}/generation_config.json`, size: 0.179 },
            { name: 'tokenizer.json', path: `${modelDir}/tokenizer.json`, size: 6.8 },
            { name: 'tokenizer_config.json', path: `${modelDir}/tokenizer_config.json`, size: 1.2 },
            { name: 'decoder_model.onnx', path: `${modelDir}/onnx/decoder_model_merged_quantized.onnx`, size: 460 }
        ];
        this.totalSize = this.files.reduce((sum, f) => sum + f.size, 0);
        this.loadedSize = 0;
        this.loadedFiles = new Set();
        this.progressCallback = null;
    }

    /**
     * Set callback for progress updates
     * Callback receives: { loaded: MB, total: MB, percent: 0-100, files: [...] }
     */
    onProgress(callback) {
        this.progressCallback = callback;
    }

    /**
     * Load all model files and track progress
     */
    async load() {
        console.log('📥 [ModelLoader] Starting file downloads...');
        console.log(`   Total size: ${this.totalSize.toFixed(1)}MB`);
        console.log(`   Files to load: ${this.files.length}`);
        console.log(`   Model path: ${this.modelPath}`);

        const results = [];

        for (const file of this.files) {
            try {
                console.log(`📥 [ModelLoader] Loading ${file.name}...`);
                await this.loadFile(file);
                results.push({ ...file, success: true });
                console.log(`✓ [ModelLoader] ${file.name} loaded successfully`);
            } catch (error) {
                console.error(`✗ [ModelLoader] Failed to load ${file.name}: ${error.message}`);
                results.push({ ...file, success: false, error: error.message });
            }
        }

        console.log(`📥 [ModelLoader] All file downloads complete. Results:`, results);
        return results;
    }

    /**
     * Load a single file and track its progress
     */
    async loadFile(file) {
        const url = `${this.modelPath}/${file.path}`;

        return new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();

            // Track download progress
            xhr.addEventListener('progress', (e) => {
                if (e.lengthComputable) {
                    const fileProgress = e.loaded / e.total;
                    const previousLoaded = this.loadedSize;
                    const fileSize = file.size;

                    // Calculate incremental progress
                    const incrementalLoaded = previousLoaded + (fileProgress * fileSize);
                    const percent = Math.round((incrementalLoaded / this.totalSize) * 100);

                    this._updateProgress(file, incrementalLoaded, percent);
                }
            });

            // Handle completion
            xhr.addEventListener('load', () => {
                if (xhr.status === 200 || xhr.status === 206) {
                    this.loadedSize += file.size;
                    this.loadedFiles.add(file.name);

                    const percent = Math.round((this.loadedSize / this.totalSize) * 100);
                    this._updateProgress(file, this.loadedSize, percent, true);

                    console.log(`   ✓ ${file.name} (${file.size}MB)`);
                    resolve();
                } else {
                    reject(new Error(`HTTP ${xhr.status}: ${url}`));
                }
            });

            // Handle errors
            xhr.addEventListener('error', () => {
                reject(new Error(`Failed to load ${url}`));
            });

            xhr.addEventListener('abort', () => {
                reject(new Error(`Aborted loading ${url}`));
            });

            // Start request
            xhr.open('GET', url);
            xhr.responseType = 'arraybuffer';
            xhr.send();
        });
    }

    /**
     * Update progress callback
     */
    _updateProgress(file, loaded, percent, isComplete = false) {
        if (this.progressCallback) {
            this.progressCallback({
                currentFile: file.name,
                loaded: parseFloat(loaded.toFixed(1)),
                total: this.totalSize,
                percent,
                filesLoaded: this.loadedFiles.size,
                totalFiles: this.files.length,
                isComplete
            });
        }
    }

    /**
     * Format bytes to MB
     */
    static formatSize(mb) {
        if (mb > 1000) {
            return (mb / 1024).toFixed(1) + 'GB';
        }
        return mb.toFixed(1) + 'MB';
    }
}
