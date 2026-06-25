export class VectorStore {
    constructor() {
        this.documents = [];
        this.chunks = [];
        this.db = null;
        this.chunkSize = 200;
        this.chunkOverlap = 25;
        this.dbVersion = 2;
        this.cacheTTL = 24 * 60 * 60 * 1000;
    }

    async init() {
        try {
            await new Promise((resolve, reject) => {
                const request = indexedDB.open('RAG_DB', this.dbVersion);

                request.onerror = () => reject(request.error);
                request.onsuccess = () => {
                    this.db = request.result;
                    resolve();
                };

                request.onupgradeneeded = (event) => {
                    const db = event.target.result;
                    if (!db.objectStoreNames.contains('documents')) {
                        const store = db.createObjectStore('documents', { keyPath: 'id', autoIncrement: true });
                        store.createIndex('source', 'source', { unique: false });
                        store.createIndex('date', 'date', { unique: false });
                    }
                    if (!db.objectStoreNames.contains('query_cache')) {
                        db.createObjectStore('query_cache', { keyPath: 'queryHash' });
                    }
                    if (!db.objectStoreNames.contains('chunks')) {
                        const chunkStore = db.createObjectStore('chunks', { keyPath: 'id', autoIncrement: true });
                        chunkStore.createIndex('parentId', 'parentId', { unique: false });
                    }
                };
            });
        } catch (e) {
            console.warn('IndexedDB unavailable, running in memory-only mode:', e.message);
            this.db = null;
        }
    }

    _chunkDocuments(documents) {
        const chunks = [];
        for (const doc of documents) {
            if (!doc.content) continue;
            const words = doc.content.split(/\s+/);
            if (words.length <= this.chunkSize) {
                chunks.push({
                    parentId: doc.id,
                    title: doc.title,
                    content: doc.content,
                    source: doc.source,
                    date: doc.date,
                    authority: doc.authority || 'user-submitted',
                    synthetic: doc.synthetic || false,
                    url: doc.url || null,
                    chunkIndex: 0,
                    wordCount: words.length
                });
                continue;
            }
            let chunkIndex = 0;
            const stride = this.chunkSize - this.chunkOverlap;
            for (let i = 0; i < words.length; i += stride) {
                const chunkWords = words.slice(i, i + this.chunkSize);
                if (chunkWords.length < 40) continue;
                chunks.push({
                    parentId: doc.id,
                    title: doc.title,
                    content: chunkWords.join(' '),
                    source: doc.source,
                    date: doc.date,
                    authority: doc.authority || 'user-submitted',
                    synthetic: doc.synthetic || false,
                    url: doc.url || null,
                    chunkIndex: chunkIndex++,
                    wordCount: chunkWords.length
                });
            }
        }
        return chunks;
    }

    async addDocuments(documents) {
        this.documents = documents;
        this.chunks = this._chunkDocuments(documents);

        if (!this.db) return;

        try {
            const transaction = this.db.transaction(['documents', 'chunks', 'query_cache'], 'readwrite');
            const docStore = transaction.objectStore('documents');
            const chunkStore = transaction.objectStore('chunks');
            const cacheStore = transaction.objectStore('query_cache');

            docStore.clear();
            chunkStore.clear();
            cacheStore.clear();

            documents.forEach(doc => {
                try { docStore.add(doc); } catch (e) { console.error('Error adding document:', e); }
            });
            this.chunks.forEach(chunk => {
                try { chunkStore.add(chunk); } catch (e) { console.error('Error adding chunk:', e); }
            });
        } catch (e) {
            console.warn('Failed to persist corpus to IndexedDB:', e.message);
        }
    }

    search(query, topK = 5) {
        const source = this.chunks.length > 0 ? this.chunks : this.documents;
        if (source.length === 0) return [];

        const queryTokens = this._tokenize(query);
        const scores = source.map((item) => {
            const score = this._calculateRelevance(queryTokens, item);
            return { ...item, score };
        });

        return scores
            .sort((a, b) => b.score - a.score)
            .slice(0, topK);
    }

    rerank(results, query) {
        const queryTokens = this._tokenize(query);
        return results
            .map(r => ({ ...r, score: this._calculateRelevance(queryTokens, r) }))
            .sort((a, b) => b.score - a.score);
    }

    _calculateRelevance(queryTokens, document) {
        const docTokens = this._tokenize(document.content);
        const docTitle = this._tokenize(document.title);

        let score = 0;

        for (const token of queryTokens) {
            if (docTitle.includes(token)) {
                score += 10;
            }
            const count = docTokens.filter(t => t === token).length;
            score += count * 2;
        }

        const normalization = Math.log(docTokens.length + 1);
        score = score / normalization;

        if (document.authority === 'official') score *= 1.2;
        if (document.synthetic) score *= 0.8;

        return score;
    }

    _tokenize(text) {
        if (!text) return [];
        return text
            .toLowerCase()
            .match(/\b\w+\b/g) || [];
    }

    formatContext(results) {
        if (results.length === 0) return '';

        let context = '';
        results.forEach((result, idx) => {
            context += `[${idx + 1}] ${result.title}\n`;
            context += `Source: ${result.source} | Date: ${result.date}\n`;
            context += `${result.content}\n\n`;
        });

        return context;
    }

    getCitation(index, results) {
        if (index < 0 || index >= results.length) {
            return null;
        }

        const doc = results[index];
        return {
            number: index + 1,
            title: doc.title,
            source: doc.source,
            date: doc.date,
            snippet: doc.content.substring(0, 200),
            url: doc.url || null
        };
    }

    async loadFromDB() {
        if (!this.db) return [];

        try {
            const transaction = this.db.transaction(['documents', 'chunks'], 'readonly');
            const docRequest = transaction.objectStore('documents').getAll();
            const chunkRequest = transaction.objectStore('chunks').getAll();

            return new Promise((resolve) => {
                docRequest.onsuccess = () => { };
                chunkRequest.onsuccess = () => { };
                transaction.oncomplete = () => {
                    this.documents = docRequest.result || [];
                    this.chunks = chunkRequest.result || [];
                    resolve(this.documents);
                };
                transaction.onerror = () => resolve([]);
            });
        } catch {
            return [];
        }
    }

    async clear() {
        this.documents = [];
        this.chunks = [];

        if (!this.db) return;

        try {
            const transaction = this.db.transaction(['documents', 'chunks', 'query_cache'], 'readwrite');
            transaction.objectStore('documents').clear();
            transaction.objectStore('chunks').clear();
            transaction.objectStore('query_cache').clear();
        } catch (e) {
            console.warn('Failed to clear IndexedDB:', e.message);
        }
    }

    _getQueryKey(query, modelId) {
        return `${modelId}::${query.toLowerCase().trim().slice(0, 200)}`;
    }

    async cacheQueryResult(query, modelId, result) {
        if (!this.db) return;
        try {
            const key = this._getQueryKey(query, modelId);
            const entry = {
                queryHash: key,
                query,
                modelId,
                ...result,
                timestamp: Date.now()
            };
            const transaction = this.db.transaction('query_cache', 'readwrite');
            transaction.objectStore('query_cache').put(entry);
        } catch (e) {
            console.warn('Failed to cache query result:', e);
        }
    }

    async getCachedQueryResult(query, modelId) {
        if (!this.db) return null;
        try {
            const key = this._getQueryKey(query, modelId);
            const transaction = this.db.transaction('query_cache', 'readonly');
            const request = transaction.objectStore('query_cache').get(key);

            return new Promise((resolve) => {
                request.onsuccess = () => {
                    const entry = request.result;
                    if (!entry) return resolve(null);
                    if (Date.now() - entry.timestamp > this.cacheTTL) {
                        this._deleteCachedQuery(key);
                        return resolve(null);
                    }
                    resolve(entry);
                };
                request.onerror = () => resolve(null);
            });
        } catch {
            return null;
        }
    }

    async _deleteCachedQuery(key) {
        if (!this.db) return;
        try {
            const transaction = this.db.transaction('query_cache', 'readwrite');
            transaction.objectStore('query_cache').delete(key);
        } catch {}
    }

    getStats() {
        return {
            totalDocuments: this.documents.length,
            totalChunks: this.chunks.length,
            totalContent: this.documents.reduce((sum, doc) => sum + doc.content.length, 0),
            sources: [...new Set(this.documents.map(d => d.source))],
            dateRange: {
                oldest: Math.min(...this.documents.map(d => new Date(d.date).getTime())),
                newest: Math.max(...this.documents.map(d => new Date(d.date).getTime()))
            }
        };
    }
}
