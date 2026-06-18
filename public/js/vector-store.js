/**
 * Vector Store
 * In-memory semantic search using embeddings
 * For MVP, uses simple TF-IDF-like relevance scoring
 */

export class VectorStore {
    constructor() {
        this.documents = [];
        this.db = null;
    }

    async init() {
        // Initialize IndexedDB for persistence
        return new Promise((resolve, reject) => {
            const request = indexedDB.open('RAG_DB', 1);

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
            };
        });
    }

    /**
     * Add documents to the store
     * @param {array} documents - Array of document objects
     */
    async addDocuments(documents) {
        this.documents = documents;

        // Persist to IndexedDB
        return new Promise((resolve, reject) => {
            try {
                const transaction = this.db.transaction('documents', 'readwrite');
                const store = transaction.objectStore('documents');

                // Clear existing documents first
                store.clear();

                documents.forEach(doc => {
                    try {
                        store.add(doc);
                    } catch (e) {
                        console.error('Error adding document to store:', e, doc);
                        // Continue with other documents
                    }
                });

                transaction.onerror = () => {
                    console.error('Transaction error:', transaction.error);
                    reject(transaction.error || new Error('IndexedDB transaction failed'));
                };
                transaction.oncomplete = () => resolve();
            } catch (e) {
                console.error('Failed to initialize IndexedDB transaction:', e);
                reject(e);
            }
        });
    }

    /**
     * Search for relevant documents
     * @param {string} query - Search query
     * @param {number} topK - Number of results to return
     * @returns {array} Top K relevant documents with scores
     */
    search(query, topK = 5) {
        if (this.documents.length === 0) {
            return [];
        }

        // Tokenize query
        const queryTokens = this._tokenize(query);

        // Score each document
        const scores = this.documents.map((doc, idx) => {
            const score = this._calculateRelevance(queryTokens, doc);
            return {
                ...doc,
                score,
                index: idx
            };
        });

        // Sort by score and return top K
        return scores
            .sort((a, b) => b.score - a.score)
            .slice(0, topK);
    }

    /**
     * Calculate relevance score between query and document
     * Uses simple TF-IDF-like scoring
     * @private
     */
    _calculateRelevance(queryTokens, document) {
        const docTokens = this._tokenize(document.content);
        const docTitle = this._tokenize(document.title);

        let score = 0;

        // Title matches are weighted higher
        for (const token of queryTokens) {
            if (docTitle.includes(token)) {
                score += 10;
            }
            // Content matches
            const count = docTokens.filter(t => t === token).length;
            score += count * 2;
        }

        // Normalize by document length to avoid bias toward long documents
        const normalization = Math.log(docTokens.length + 1);
        score = score / normalization;

        // Apply metadata boost
        if (document.authority === 'official') score *= 1.2;
        if (document.synthetic) score *= 0.8;

        return score;
    }

    /**
     * Tokenize text into lowercase words
     * @private
     */
    _tokenize(text) {
        if (!text) return [];
        return text
            .toLowerCase()
            .match(/\b\w+\b/g) || [];
    }

    /**
     * Format search results as context for the model
     * @param {array} results - Search results from search()
     * @returns {string} Formatted context string with citations
     */
    formatContext(results) {
        if (results.length === 0) {
            return '';
        }

        let context = '';
        results.forEach((result, idx) => {
            context += `[${idx + 1}] ${result.title}\n`;
            context += `Source: ${result.source} | Date: ${result.date}\n`;
            context += `${result.content.substring(0, 300)}...\n\n`;
        });

        return context;
    }

    /**
     * Get document metadata for citation
     * @param {number} index - Document index in search results
     * @param {array} results - Original search results
     * @returns {object} Citation metadata
     */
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

    /**
     * Load documents from IndexedDB
     * @returns {array} All stored documents
     */
    async loadFromDB() {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction('documents', 'readonly');
            const store = transaction.objectStore('documents');
            const request = store.getAll();

            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
                this.documents = request.result;
                resolve(this.documents);
            };
        });
    }

    /**
     * Clear all documents
     */
    async clear() {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction('documents', 'readwrite');
            const store = transaction.objectStore('documents');
            const request = store.clear();

            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
                this.documents = [];
                resolve();
            };
        });
    }

    /**
     * Get statistics about the corpus
     * @returns {object} Corpus stats
     */
    getStats() {
        return {
            totalDocuments: this.documents.length,
            totalContent: this.documents.reduce((sum, doc) => sum + doc.content.length, 0),
            sources: [...new Set(this.documents.map(d => d.source))],
            dateRange: {
                oldest: Math.min(...this.documents.map(d => new Date(d.date).getTime())),
                newest: Math.max(...this.documents.map(d => new Date(d.date).getTime()))
            }
        };
    }
}
