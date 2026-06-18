/**
 * RAG Pipeline
 * Orchestrates retrieval and generation for evidence-grounded answers
 */

export class RAGPipeline {
    constructor(modelManager, vectorStore) {
        this.modelManager = modelManager;
        this.vectorStore = vectorStore;
        this.retrievalTopK = 5;
        this.minRelevanceScore = 0.1; // Minimum relevance to use for context
    }

    /**
     * Process a user query through the full RAG pipeline
     * @param {string} query - User query
     * @returns {object} Result with answer, sources, confidence, etc.
     */
    async process(query) {
        console.log('🔄 Processing query:', query);

        try {
            // Step 1: Classify the request
            const classification = await this.modelManager.classify(query);
            console.log('Classification:', classification);

            if (classification === 'REFUSE') {
                return this._handleRefusal(query);
            }

            // Step 2: Rewrite query for better retrieval
            const rewrittenQuery = await this.modelManager.rewriteQuery(query);
            console.log('Rewritten query:', rewrittenQuery);

            // Step 3: Retrieve relevant documents
            const searchResults = this.vectorStore.search(rewrittenQuery, this.retrievalTopK);
            console.log(`Retrieved ${searchResults.length} documents`);

            if (searchResults.length === 0) {
                return this._handleNoEvidence(query);
            }

            // Step 4: Filter by minimum relevance
            const relevantDocs = searchResults.filter(
                doc => doc.score > this.minRelevanceScore
            );

            if (relevantDocs.length === 0) {
                return this._handleWeakEvidence(query);
            }

            // Step 5: Format context
            const context = this.vectorStore.formatContext(relevantDocs);

            // Step 6: Synthesize answer from context
            const { answer } = await this.modelManager.synthesizeAnswer(
                context,
                query
            );

            // Step 7: Strip inline "Sources:" section from answer (model appends it)
            const cleanAnswer = this._sanitizeAnswer(answer);

            // Step 8: Build sources from all retrieved documents
            const sources = this._buildSourcesList(relevantDocs);

            // Step 9: Calculate confidence from relevance score
            const relevanceScore = relevantDocs[0].score;
            const confidence = relevanceScore > 0.7 ? 'high' : relevanceScore > 0.3 ? 'medium' : 'low';

            return {
                answer: cleanAnswer,
                sources,
                confidence,
                refused: false,
                metadata: {
                    query,
                    rewrittenQuery,
                    retrievalScore: relevanceScore,
                    documentCount: relevantDocs.length
                }
            };

        } catch (error) {
            console.error('Pipeline error:', error);
            throw error;
        }
    }

    /**
     * Handle refusal case
     * @private
     */
    async _handleRefusal(query) {
        const refusalMessage = await this.modelManager.generateRefusal(query);

        // Try to suggest a related query
        const suggestedQuery = this._suggestAlternative(query);

        return {
            refusalMessage,
            suggestedQuery,
            refused: true,
            sources: null
        };
    }

    /**
     * Handle case where no relevant documents were found
     * @private
     */
    async _handleNoEvidence(query) {
        const refusalMessage = `I don't have any relevant information in my knowledge base to answer your question about "${query}". `;
        const suggestedQuery = this._suggestAlternative(query);

        return {
            refusalMessage: refusalMessage + `Would you like to ask: "${suggestedQuery}"?`,
            suggestedQuery,
            refused: true,
            sources: null
        };
    }

    /**
     * Handle case where evidence is weak
     * @private
     */
    async _handleWeakEvidence(query) {
        const refusalMessage = `I have insufficient evidence to confidently answer your question about "${query}". `;
        const suggestedQuery = this._suggestAlternative(query);

        return {
            refusalMessage: refusalMessage + `Try asking: "${suggestedQuery}"?`,
            suggestedQuery,
            refused: true,
            sources: null
        };
    }

    /**
     * Suggest an alternative energy-related query
     * @private
     */
    _suggestAlternative(originalQuery) {
        const suggestions = [
            'What are the main renewable energy sources?',
            'How does solar energy work?',
            'What is the role of wind power in energy transition?',
            'Tell me about energy efficiency strategies',
            'What are the benefits of renewable energy?',
            'How is nuclear energy used in energy transition?',
            'What are energy storage solutions?',
            'Tell me about geothermal energy'
        ];

        // Return a random suggestion
        return suggestions[Math.floor(Math.random() * suggestions.length)];
    }

    /**
     * Strip inline "Sources:" section from model answer
     * @private
     */
    _sanitizeAnswer(answer) {
        const match = answer.match(/\n\s*Sources?\s*:/i);
        if (match) {
            return answer.substring(0, match.index).trim();
        }
        return answer;
    }

    /**
     * Build source list from all retrieved documents
     * @private
     */
    _buildSourcesList(searchResults) {
        return searchResults
            .map((doc, i) => this.vectorStore.getCitation(i, searchResults))
            .filter(Boolean);
    }

    /**
     * Get pipeline statistics
     */
    getStats() {
        return {
            corpusStats: this.vectorStore.getStats(),
            retrievalTopK: this.retrievalTopK,
            minRelevanceScore: this.minRelevanceScore
        };
    }
}
