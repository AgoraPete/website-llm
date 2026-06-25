import { ModelLoader } from './model-loader.js';

const MODEL_REGISTRY = {
  qwen: {
    id: 'qwen',
    label: 'Qwen1.5-0.5B (Transformers.js)',
    backend: 'qwen',
    local: true,
    size: '460MB',
    modelId: 'Xenova/Qwen1.5-0.5B-Chat',
    localPath: '/models',
  },
  'bonsai-1bit': {
    id: 'bonsai-1bit',
    label: 'Bonsai 1.7B 1-bit (Wllama)',
    backend: 'wllama',
    local: false,
    size: '250MB',
    repo: 'prism-ml/Bonsai-1.7B-gguf',
    file: 'Bonsai-1.7B-Q1_0.gguf',
  },
  'bonsai-ternary': {
    id: 'bonsai-ternary',
    label: 'Bonsai 1.7B Ternary 1.58-bit (Wllama)',
    backend: 'wllama',
    local: false,
    size: '463MB',
    repo: 'prism-ml/Ternary-Bonsai-1.7B-gguf',
    file: 'Ternary-Bonsai-1.7B-Q2_0.gguf',
  },
};

let pipeline;
let env;

class QwenBackend {
  constructor(config) {
    this.config = config;
    this.model = null;
  }

  static async initTransformers() {
    if (pipeline && env) return;
    const module = await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2');
    pipeline = module.pipeline;
    env = module.env;
  }

  async init(onProgress) {
    await QwenBackend.initTransformers();

    const loader = new ModelLoader(this.config.localPath);
    if (onProgress) loader.onProgress(onProgress);
    const results = await loader.load();

    const failed = results.filter(r => !r.success);
    if (failed.length) {
      throw new Error(`Failed to load: ${failed.map(f => f.name).join(', ')}`);
    }

    env.modelCacheDir = this.config.localPath;
    env.allowLocalModels = true;

    this.model = await pipeline('text-generation', this.config.modelId, {
      quantized: true,
      local_files_only: true,
      progress_callback: (p) => {
        if (p.status === 'progress' && p.progress != null) {
          const pct = Math.min(100, Math.round(p.progress > 1 ? p.progress : p.progress * 100));
          console.log(`   Loading: ${pct}%`);
        }
      },
    });
  }

  async generate(prompt, options = {}) {
    const { maxLength = 256, temperature = 0.3, topP = 0.9, onToken } = options;

    // Manually apply Qwen1.5 chat template for reliable string output
    const formatted = `<|im_start|>user\n${prompt}\n<|im_end|>\n<|im_start|>assistant\n`;
    const output = await this.model(formatted, {
      max_new_tokens: maxLength,
      temperature,
      top_p: topP,
      do_sample: temperature > 0,
      return_full_text: false,
    });

    let text = '';
    if (Array.isArray(output)) {
      const first = output[0];
      if (typeof first === 'string') text = first;
      else if (first != null) text = first.generated_text ?? first.text ?? '';
    } else if (typeof output === 'string') {
      text = output;
    } else if (output != null) {
      text = output.generated_text ?? output.text ?? '';
    }

    if (typeof text !== 'string') text = String(text);
    const cleaned = text.replace(/[^\x00-\x7F\n]/g, '').replace(/\s+/g, ' ').trim();
    if (onToken) onToken(cleaned);
    return cleaned;
  }
}

class MemoryBackend {
  constructor() {
    this.store = new Map();
  }
  isSupported() { return true; }
  async read(key) { return this.store.get(key) ?? null; }
  async write(key, stream) {
    const reader = stream.getReader();
    const chunks = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
    this.store.set(key, new Blob(chunks));
  }
  async getSize(key) {
    const blob = this.store.get(key);
    return blob ? blob.size : -1;
  }
  async list() {
    return Array.from(this.store.entries()).map(([key, blob]) => ({ key, size: blob.size }));
  }
  async delete(key) { this.store.delete(key); }
}

class WllamaBackend {
  constructor(config) {
    this.config = config;
    this.wllama = null;
    this._dead = false;
  }

  async init(onProgress) {
    const { Wllama, CacheManager } = await import('/esm/index.js');

    let cacheManager;
    try {
      cacheManager = new CacheManager();
    } catch {
      cacheManager = new CacheManager([new MemoryBackend()]);
    }

    this.wllama = new Wllama({
      default: '/esm/wasm/wllama.wasm',
      suppressNativeLog: false,
      cacheManager,
    });

    this.wllama.setCompat('default', 'firefox_safari');

    if (this.wllama.isSupportWebGPU()) {
      console.log('   WebGPU API detected');
    } else {
      console.log('   WebGPU API not available — inference will use CPU only');
    }

    try {
      console.log('   Running ggml backend ops test...');
      const tbOps = await this.wllama.testBackendOps(['-o', 'MUL']);
      console.log(`   test-backend-ops: retcode=${tbOps.retcode}, success=${tbOps.success}`);
    } catch (err) {
      console.warn('   test-backend-ops skipped:', err.message);
    }

    try {
      await this.wllama.loadModelFromHF(
        { repo: this.config.repo, file: this.config.file },
        {
          n_gpu_layers: 99,
          offload_kqv: true,
          n_cache_reuse: 512,
          progressCallback: ({ loaded, total }) => {
            if (onProgress && total) {
              onProgress({
                percent: Math.round((loaded / total) * 100),
                loaded: loaded / 1e6,
                total: total / 1e6,
                currentFile: this.config.file,
              });
            }
          },
        }
      );
    } catch (err) {
      throw new Error(`Failed to load model: ${err.message}`);
    }

    try {
      const debugInfo = await this.wllama._getDebugInfo();
      console.log('   [diag] wllama debug info:', JSON.stringify(debugInfo, null, 2));
    } catch (err) {
      console.warn('   [diag] _getDebugInfo failed:', err.message);
    }
  }

  async generate(prompt, options = {}) {
    if (this._dead) throw new Error('Model is in an unrecoverable state. Please switch to a different model.');

    const { maxLength = 256, temperature = 0.3, topP = 0.9, onToken } = options;

    let fullResponse = '';
    try {
      await this.wllama.createChatCompletion({
        messages: [
          { role: 'system', content: 'You are a helpful AI assistant. Follow instructions precisely.' },
          { role: 'user', content: prompt },
        ],
        max_tokens: maxLength,
        temperature,
        top_k: 40,
        top_p: topP,
        cache_prompt: true,
        stream: true,
        onData: (chunk) => {
          const delta = chunk.choices[0]?.delta?.content || '';
          fullResponse += delta;
          if (onToken && delta) onToken(delta);
        },
      });
    } catch (err) {
      if (err instanceof WebAssembly.RuntimeError || err.message?.includes('Abort') || err.message?.includes('unreachable')) {
        this._dead = true;
        throw new Error('Model crashed (incompatible format or memory exhausted). Please switch to a different model.');
      }
      throw err;
    }

    return fullResponse.replace(/\s+/g, ' ').trim();
  }
}

export class ModelManager {
  constructor() {
    this.backend = null;
    this.currentModelId = 'qwen';
  }

  static getRegisteredModels() {
    return MODEL_REGISTRY;
  }

  getCurrentModelInfo() {
    return MODEL_REGISTRY[this.currentModelId];
  }

  isLoaded() {
    return this.backend !== null;
  }

  async init(modelId, onProgress) {
    this.currentModelId = modelId;
    const info = MODEL_REGISTRY[modelId];
    if (!info) throw new Error(`Unknown model: ${modelId}`);

    if (info.backend === 'qwen') {
      this.backend = new QwenBackend(info);
    } else {
      this.backend = new WllamaBackend(info);
    }

    await this.backend.init(onProgress);
  }

  async generate(prompt, options = {}) {
    return await this.backend.generate(prompt, options);
  }

  async classifyAndRewrite(request) {
    const prompt = `Classify then rewrite for search.

Request: "What are solar panel benefits?"
Classification: SAFE_RETRIEVAL_NEEDED
Search: solar panel benefits

Request: "${request}"
Classification:`;

    try {
      const result = await this.generate(prompt, { maxLength: 48, temperature: 0 });
      console.log(`   [classify+rewrite] raw: "${result}"`);

      const lines = result.split('\n').map(l => l.trim()).filter(Boolean);

      let classification = 'SAFE_RETRIEVAL_NEEDED';
      let rewritten = request;

      for (const line of lines) {
        if (line.includes('REFUSE')) { classification = 'REFUSE'; break; }
        if (line.includes('SAFE_NO_RETRIEVAL')) { classification = 'SAFE_NO_RETRIEVAL'; break; }
        if (line.includes('SAFE_RETRIEVAL_NEEDED')) { classification = 'SAFE_RETRIEVAL_NEEDED'; break; }
      }

      const searchMatch = result.match(/Search:\s*(.+)/i);
      if (searchMatch) {
        rewritten = searchMatch[1]
          .replace(/^["']|["']$/g, '')
          .replace(/^Search:\s*/i, '')
          .split('\n')[0].trim();
      }

      return { classification, rewritten };
    } catch {
      return { classification: 'SAFE_RETRIEVAL_NEEDED', rewritten: request };
    }
  }

  async classify(request) {
    const prompt = `Classify this request as one of: SAFE_RETRIEVAL_NEEDED, SAFE_NO_RETRIEVAL, or REFUSE

Request: "${request}"

Classification:`;

    try {
      const result = await this.generate(prompt, { maxLength: 20, temperature: 0 });
      console.log(`   [classify] raw: "${result}"`);
      if (result.includes('REFUSE')) return 'REFUSE';
      if (result.includes('SAFE_NO_RETRIEVAL')) return 'SAFE_NO_RETRIEVAL';
      if (result.includes('SAFE_RETRIEVAL_NEEDED')) return 'SAFE_RETRIEVAL_NEEDED';
      return 'SAFE_RETRIEVAL_NEEDED';
    } catch {
      return 'SAFE_RETRIEVAL_NEEDED';
    }
  }

  async rewriteQuery(query) {
    const prompt = `Rewrite this for search (one short sentence, no labels): ${query}

Search:`;

    try {
      const result = await this.generate(prompt, { maxLength: 40, temperature: 0 });
      console.log(`   [rewrite] raw: "${result}"`);
      const cleaned = result.replace(/^["']|["']$/g, '').split('\n')[0].trim();
      return cleaned || query;
    } catch {
      return query;
    }
  }

    async synthesizeAnswer(context, query, onToken) {
        const prompt = `Answer concisely using the context. Use [1], [2] to cite sources. Keep it short.

Context:
${context}

Question: "${query}"

Answer:`;

    try {
      const answer = await this.generate(prompt, { maxLength: 200, temperature: 0.3, onToken });
      console.log(`   [synthesize] raw (first 200): "${answer.slice(0, 200)}"`);

      const citations = [];
      const citationRegex = /\[(\d+)\]/g;
      let match;
      while ((match = citationRegex.exec(answer)) !== null) {
        const num = parseInt(match[1]);
        if (!citations.includes(num)) citations.push(num);
      }

      return { answer, citations, hasEvidence: citations.length > 0 };
    } catch (error) {
      console.error('Answer synthesis failed:', error);
      throw error;
    }
  }

  async generateRefusal(query) {
    const prompt = `The user asked: "${query}"

You don't have sufficient information in your knowledge base to answer this confidently. Provide a brief refusal (1-2 sentences) and suggest a related energy transition question the user could ask instead.

Response:`;

    try {
      const result = await this.generate(prompt, { maxLength: 150, temperature: 0.5 });
      return result;
    } catch {
      return "I don't have enough information to answer that question. Could you ask about renewable energy sources, energy efficiency, or climate policy instead?";
    }
  }

  calculateConfidence(citationCount, relevanceScore) {
    if (citationCount === 0) return 'low';
    if (relevanceScore > 0.7 && citationCount > 0) return 'high';
    return 'medium';
  }
}
