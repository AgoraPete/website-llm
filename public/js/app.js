import { ModelManager } from './model-manager.js';
import { VectorStore } from './vector-store.js';
import { RAGPipeline } from './rag-pipeline.js';
import { UIManager } from './ui-manager.js';
import { CorpusLoader } from './corpus-loader.js';
import { Diagnostics } from './diagnostics.js';

class App {
    constructor() {
        this.modelManager = new ModelManager();
        this.vectorStore = null;
        this.ragPipeline = null;
        this.uiManager = new UIManager();
        this.isReady = false;
        this.modelLoading = false;
    }

    async init() {
        try {
            console.log('\n' + '='.repeat(60));
            console.log('🚀 Energy Transition Q&A - Initialization');
            console.log('='.repeat(60) + '\n');

            if (window.location.hash === '#diagnostics') {
                await Diagnostics.runDiagnostics();
            }

            this.uiManager.setStatus('model-status', 'Loading Qwen1.5-0.5B from local cache...', 'loading');

            await this.modelManager.init('qwen', (progress) => {
                this.uiManager.updateDownloadProgress(progress);
            });

            this.uiManager.setStatus('model-status', '✓ Qwen1.5-0.5B ready', 'ready');

            this.vectorStore = new VectorStore();
            await this.vectorStore.init();

            const corpusLoader = new CorpusLoader();
            const corpus = await corpusLoader.loadCorpus();
            await this.vectorStore.addDocuments(corpus);
            this.uiManager.setStatus('corpus-status', `✓ Corpus loaded (${corpus.length} docs)`, 'ready');

            this.ragPipeline = new RAGPipeline(this.modelManager, this.vectorStore);

            this.setupEventHandlers();
            this.setupModelSelector();

            this.isReady = true;
            this.uiManager.enableInput();
            document.getElementById('load-model-btn').disabled = false;
            this.uiManager.log('System ready');
        } catch (error) {
            console.error('🚨 Failed to initialize:', error);
            this.uiManager.showInitializationError(
                `Failed to initialize: ${error.message}<br><br>` +
                `<strong>Check browser console (F12) for details.</strong>`
            );
            this.uiManager.showError(`System initialization failed: ${error.message}`);
        }
    }

    setupEventHandlers() {
        const form = document.getElementById('query-form');
        const input = document.getElementById('query-input');
        const button = document.getElementById('query-button');
        const drawerBtn = document.getElementById('close-drawer');

        const submitQuery = () => {
            const query = input.value.trim();
            if (query) {
                input.value = '';
                this.handleQuery(query);
            }
        };

        button.addEventListener('click', submitQuery);

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.repeat) {
                e.preventDefault();
                submitQuery();
            }
        });

        drawerBtn.addEventListener('click', () => {
            this.uiManager.closeSourceDrawer();
        });
    }

    setupModelSelector() {
        const select = document.getElementById('model-select');
        const loadBtn = document.getElementById('load-model-btn');

        loadBtn.addEventListener('click', async () => {
            if (this.modelLoading) return;
            const modelId = select.value;
            if (modelId === this.modelManager.currentModelId && this.modelManager.isLoaded()) {
                this.uiManager.addAssistantMessage(`Already using ${select.options[select.selectedIndex].text}`);
                return;
            }
            await this.switchModel(modelId);
        });
    }

    async switchModel(modelId) {
        if (this.modelLoading) return;
        this.modelLoading = true;

        const select = document.getElementById('model-select');
        const loadBtn = document.getElementById('load-model-btn');
        const submitBtn = document.getElementById('query-button');
        const input = document.getElementById('query-input');

        loadBtn.disabled = true;
        submitBtn.disabled = true;
        input.disabled = true;

        const info = this.modelManager.constructor.getRegisteredModels()[modelId];
        this.uiManager.setStatus('model-status', `Loading ${info.label}...`, 'loading');
        this.uiManager.updateModelProgress(`📦 Loading ${info.label} (${info.size})...`);

        try {
            this.modelManager.backend = null;
            await this.modelManager.init(modelId, (progress) => {
                this.uiManager.updateDownloadProgress(progress);
            });

            this.ragPipeline = new RAGPipeline(this.modelManager, this.vectorStore);

            this.uiManager.setStatus('model-status', `✓ ${info.label} ready`, 'ready');
            this.uiManager.updateModelProgress(`✓ ${info.label} loaded`);

            if (this.isReady) {
                submitBtn.disabled = false;
                input.disabled = false;
            }
            loadBtn.disabled = false;

            this.uiManager.addAssistantMessage(`Switched to ${info.label}. The RAG pipeline will now use this model.`);
        } catch (error) {
            console.error('Model switch failed:', error);
            this.uiManager.setStatus('model-status', `✗ Failed: ${error.message}`, 'loading');
            this.uiManager.showError(`Failed to load ${info.label}: ${error.message}`);
            loadBtn.disabled = false;
            if (this.isReady) {
                submitBtn.disabled = false;
                input.disabled = false;
            }
        } finally {
            this.modelLoading = false;
        }
    }

    async handleQuery(query) {
        if (!this.isReady || !this.modelManager.isLoaded()) return;

        const startTime = performance.now();

        try {
            this.uiManager.addUserMessage(query);
            this.uiManager.setLoading(true);
            this.uiManager.showThinking();

            // Yield to browser so user message + thinking paint before pipeline
            await new Promise(r => setTimeout(r, 30));

            const streamingMsg = this.uiManager.createStreamingMessage();

            const result = await this.ragPipeline.process(query, (token) => {
                streamingMsg.append(token);
            });

            this.uiManager.hideThinking();

            const elapsed = ((performance.now() - startTime) / 1000).toFixed(1);

            if (result.refused) {
                streamingMsg.remove();
                this.uiManager.addAssistantMessage(
                    result.refusalMessage,
                    null,
                    'Refused',
                    result.suggestedQuery,
                    elapsed
                );
            } else {
                streamingMsg.finalize(
                    result.sources,
                    result.confidence,
                    elapsed
                );
            }
        } catch (error) {
            this.uiManager.hideThinking();
            streamingMsg.remove();
            console.error('Query processing failed:', error);
            const elapsed = ((performance.now() - startTime) / 1000).toFixed(1);
            this.uiManager.addAssistantMessage(
                `Error: ${error.message}`,
                null,
                'Error',
                null,
                elapsed
            );
        } finally {
            this.uiManager.setLoading(false);
        }
    }
}

function initializeApp() {
    const app = new App();
    app.init();
    window.__app = app;
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeApp);
} else {
    initializeApp();
}
