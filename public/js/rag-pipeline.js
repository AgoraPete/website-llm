/**
 * RAG Pipeline
 * Orchestrates retrieval and generation for evidence-grounded answers
 */

const ENERGY_KEYWORDS = [
    'solar', 'wind', 'energy', 'renewable', 'climate', 'carbon',
    'greenhouse', 'emission', 'electric', 'power', 'grid', 'battery',
    'nuclear', 'geothermal', 'hydro', 'biomass', 'turbine', 'panel',
    'photovoltaic', 'efficiency', 'insulation', 'hvac', 'led',
    'clean energy', 'fossil fuel', 'natural gas', 'coal',
    'sustainability', 'transition', 'heat pump', 'ev', 'electric vehicle',
    'energy storage', 'smart grid', 'distributed generation',
    'net zero', 'carbon capture', 'recycling', 'conservation',
    'energy policy', 'epa', 'environment',
];

export class RAGPipeline {
    constructor(modelManager, vectorStore) {
        this.modelManager = modelManager;
        this.vectorStore = vectorStore;
        this.retrievalTopK = 3;
        this.minRelevanceScore = 0.1; // Minimum relevance to use for context
    }

    /**
     * Process a user query through the full RAG pipeline
     * @param {string} query - User query
     * @param {function} onToken - Optional callback for streaming tokens
     * @returns {object} Result with answer, sources, confidence, etc.
     */
    async process(query, onToken) {
        console.log('🔄 Processing query:', query);

        try {
            // Step 0: Check query cache
            const modelId = this.modelManager.currentModelId;
            const cached = await this.vectorStore.getCachedQueryResult(query, modelId);
            if (cached) {
                console.log('   [cache-hit] returning cached result');
                if (cached.refused) {
                    return {
                        refusalMessage: cached.refusalMessage,
                        suggestedQuery: cached.suggestedQuery,
                        refused: true,
                        sources: null
                    };
                }
                if (onToken) {
                    onToken(cached.answer);
                }
                return {
                    answer: cached.answer,
                    sources: cached.sources,
                    confidence: cached.confidence,
                    refused: false,
                    metadata: {
                        query,
                        rewrittenQuery: cached.rewrittenQuery,
                        retrievalScore: cached.retrievalScore,
                        documentCount: cached.documentCount,
                        cached: true
                    }
                };
            }

            const q = query.toLowerCase();
            const isEnergyQuery = ENERGY_KEYWORDS.some(kw => q.includes(kw));

            let classification, rewrittenQuery, searchResults;

            if (isEnergyQuery) {
                classification = 'SAFE_RETRIEVAL_NEEDED';
                rewrittenQuery = query;
                searchResults = this.vectorStore.search(rewrittenQuery, this.retrievalTopK);
                console.log('   [fast-path] energy keyword match, using raw query');
            } else {
                const [rawResults, classifyResult] = await Promise.all([
                    this.vectorStore.search(query, this.retrievalTopK * 2),
                    this.modelManager.classifyAndRewrite(query)
                ]);

                classification = classifyResult.classification;
                rewrittenQuery = classifyResult.rewritten;
                console.log('   [llm-path] Classification:', classification, '| Rewritten:', rewrittenQuery);

                if (classification === 'REFUSE') {
                    return this._handleRefusal(query);
                }

                if (rewrittenQuery !== query) {
                    searchResults = this.vectorStore.rerank(rawResults, rewrittenQuery)
                        .slice(0, this.retrievalTopK);
                } else {
                    searchResults = rawResults;
                }
            }

            const relevantDocs = searchResults.filter(
                doc => doc.score > this.minRelevanceScore
            );

            if (relevantDocs.length === 0) {
                return this._handleWeakEvidence(query);
            }

            const context = this.vectorStore.formatContext(relevantDocs);
            const { answer } = await this.modelManager.synthesizeAnswer(context, query, onToken);
            const cleanAnswer = this._sanitizeAnswer(answer);
            const sources = this._buildSourcesList(relevantDocs);
            const relevanceScore = relevantDocs[0].score;
            const confidence = relevanceScore > 0.7 ? 'high' : relevanceScore > 0.3 ? 'medium' : 'low';

            const result = {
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

            this.vectorStore.cacheQueryResult(query, modelId, {
                answer: cleanAnswer,
                sources,
                confidence,
                rewrittenQuery,
                retrievalScore: relevanceScore,
                documentCount: relevantDocs.length,
                refused: false
            });

            return result;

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
