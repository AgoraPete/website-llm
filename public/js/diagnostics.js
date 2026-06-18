/**
 * Diagnostics Tool
 * Helps identify issues with model loading and setup
 */

export class Diagnostics {
    static async runDiagnostics() {
        console.log('\n' + '='.repeat(60));
        console.log('🔍 DIAGNOSTICS: System Check');
        console.log('='.repeat(60) + '\n');

        // 1. Browser Information
        console.log('📱 Browser Information:');
        console.log(`   User Agent: ${navigator.userAgent.substring(0, 100)}`);
        console.log(`   Online: ${navigator.onLine ? 'Yes' : 'No'}`);
        console.log();

        // 2. Network & HTTPS
        console.log('🔒 Security:');
        console.log(`   HTTPS: ${window.location.protocol === 'https:' ? 'Yes ✓' : 'No ⚠'}`);
        console.log(`   Origin: ${window.location.origin}`);
        console.log();

        // 3. Service Worker Support
        console.log('⚙️  Service Worker:');
        if ('serviceWorker' in navigator) {
            try {
                const registrations = await navigator.serviceWorker.getRegistrations();
                console.log(`   Supported: Yes ✓`);
                console.log(`   Registered: ${registrations.length > 0 ? 'Yes ✓' : 'No'}`);
                if (registrations.length > 0) {
                    registrations.forEach((reg, i) => {
                        console.log(`     [${i}] ${reg.scope}`);
                    });
                }
            } catch (error) {
                console.log(`   Supported: Yes ✓`);
                console.log(`   Registered: Error - ${error.message}`);
            }
        } else {
            console.log(`   Supported: No ⚠`);
        }
        console.log();

        // 4. IndexedDB Support
        console.log('💾 Storage:');
        if ('indexedDB' in window) {
            console.log(`   IndexedDB: Supported ✓`);
            try {
                const dbs = await indexedDB.databases?.();
                if (dbs) {
                    console.log(`   Databases: ${dbs.length}`);
                    dbs.forEach(db => console.log(`     - ${db.name}`));
                }
            } catch (error) {
                console.log(`   Databases: ${error.message}`);
            }
        } else {
            console.log(`   IndexedDB: Not supported ⚠`);
        }
        console.log();

        // 5. Model Files Check
        console.log('📦 Model Files:');
        await this.checkModelFiles();
        console.log();

        // 6. Corpus Check
        console.log('📚 Corpus:');
        await this.checkCorpusFile();
        console.log();

        // 7. Memory & Performance
        console.log('⚡ Performance:');
        if (performance.memory) {
            const mem = performance.memory;
            console.log(`   Used Memory: ${(mem.usedJSHeapSize / 1048576).toFixed(1)}MB / ${(mem.jsHeapSizeLimit / 1048576).toFixed(1)}MB`);
        } else {
            console.log(`   Memory Info: Not available`);
        }
        console.log();

        console.log('='.repeat(60));
        console.log('✓ Diagnostics complete');
        console.log('='.repeat(60) + '\n');
    }

    static async checkModelFiles() {
        const modelPath = '/models';
        const files = [
            'config.json',
            'generation_config.json',
            'tokenizer.json',
            'tokenizer_config.json',
            'onnx/decoder_model_merged_quantized.onnx'
        ];

        for (const file of files) {
            const url = `${modelPath}/${file}`;
            try {
                const response = await fetch(url, { method: 'HEAD' });
                const size = response.headers.get('content-length');
                const status = response.ok ? '✓' : `⚠ (${response.status})`;
                const sizeStr = size ? ` (${this.formatBytes(parseInt(size))})` : '';
                console.log(`   ${status} ${file}${sizeStr}`);
            } catch (error) {
                console.log(`   ✗ ${file} - ${error.message}`);
            }
        }
    }

    static async checkCorpusFile() {
        const corpusPath = '/data/corpus.json';
        try {
            const response = await fetch(corpusPath);
            if (response.ok) {
                const data = await response.json();
                console.log(`   ✓ Corpus loaded`);
                console.log(`     Documents: ${data.length}`);
                console.log(`     File size: ${response.headers.get('content-length') ? this.formatBytes(parseInt(response.headers.get('content-length'))) : 'Unknown'}`);
            } else {
                console.log(`   ✗ Corpus HTTP ${response.status}`);
            }
        } catch (error) {
            console.log(`   ✗ Corpus error: ${error.message}`);
        }
    }

    static formatBytes(bytes) {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return Math.round((bytes / Math.pow(k, i)) * 10) / 10 + ' ' + sizes[i];
    }
}

// Run diagnostics on page load
if (window.location.hash === '#diagnostics' || localStorage.getItem('enableDiagnostics')) {
    window.addEventListener('load', () => {
        Diagnostics.runDiagnostics();
    });
}

// Also expose globally for manual use
window.runDiagnostics = () => Diagnostics.runDiagnostics();
