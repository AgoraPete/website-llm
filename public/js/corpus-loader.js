/**
 * Corpus Loader
 * Loads documents from various sources
 */

export class CorpusLoader {
    constructor() {
        this.corpusUrl = '/data/corpus.json';
    }

    /**
     * Load corpus from JSON file
     * @returns {array} Array of document objects
     */
    async loadCorpus() {
        try {
            const response = await fetch(this.corpusUrl);
            if (!response.ok) {
                throw new Error(`Failed to load corpus: ${response.statusText}`);
            }

            const corpus = await response.json();
            console.log(`✓ Loaded ${corpus.length} documents`);

            // Validate corpus structure
            this._validateCorpus(corpus);

            return corpus;

        } catch (error) {
            console.error('Corpus load error:', error);
            // Return empty corpus if file not found (for development)
            return this._getDefaultCorpus();
        }
    }

    /**
     * Validate corpus structure
     * @private
     */
    _validateCorpus(corpus) {
        if (!Array.isArray(corpus)) {
            throw new Error('Corpus must be an array');
        }

        const required = ['id', 'title', 'content', 'source', 'date'];
        for (const doc of corpus) {
            for (const field of required) {
                if (!(field in doc)) {
                    throw new Error(`Missing required field: ${field}`);
                }
            }
        }
    }

    /**
     * Get default corpus for development/testing
     * @private
     */
    _getDefaultCorpus() {
        return [
            {
                id: '1',
                title: 'Solar Energy Fundamentals',
                content: 'Solar panels convert sunlight into electricity using photovoltaic cells. These cells contain semiconductor material that generates electric current when exposed to photons from sunlight. Solar energy is a renewable energy source that does not produce greenhouse gases.',
                source: 'Energy Resources Guide',
                date: '2024-01-15',
                authority: 'official',
                synthetic: false,
                url: 'https://example.com/solar'
            },
            {
                id: '2',
                title: 'Wind Power Technology',
                content: 'Wind turbines convert kinetic energy from wind into electrical power. Modern wind turbines typically have three blades that rotate 12-16 rpm in moderate winds. Wind energy is one of the fastest growing renewable energy sources globally.',
                source: 'Renewable Energy Handbook',
                date: '2024-02-20',
                authority: 'official',
                synthetic: false,
                url: 'https://example.com/wind'
            },
            {
                id: '3',
                title: 'Geothermal Energy Basics',
                content: 'Geothermal energy uses heat from inside the Earth to generate electricity and provide direct heating. Geothermal power plants can operate 24/7, unlike solar and wind which are intermittent. Geothermal energy has a very small environmental footprint.',
                source: 'Energy Resources Guide',
                date: '2024-03-10',
                authority: 'official',
                synthetic: true,
                url: null
            },
            {
                id: '4',
                title: 'Climate Policy Overview',
                content: 'Climate policy addresses the mitigation and adaptation of climate change. Key policies include carbon pricing, renewable energy mandates, and energy efficiency standards. International agreements like the Paris Agreement commit countries to reducing greenhouse gas emissions.',
                source: 'Climate Policy Database',
                date: '2024-01-30',
                authority: 'official',
                synthetic: true,
                url: null
            },
            {
                id: '5',
                title: 'Unrelated: Ancient Roman History',
                content: 'The Roman Empire was one of the largest empires in ancient history. It lasted for over 400 years and covered much of Europe, North Africa, and the Middle East. The Roman civilization made significant contributions to law, architecture, and literature.',
                source: 'History Encyclopedia',
                date: '2024-01-01',
                authority: 'official',
                synthetic: false,
                url: 'https://example.com/rome'
            },
            {
                id: '6',
                title: 'Energy Efficiency in Buildings',
                content: 'Building energy efficiency reduces the amount of energy needed to provide heating, cooling, lighting, and hot water. Strategies include improving insulation, using efficient HVAC systems, and installing LED lighting. Buildings account for about 40% of global energy consumption.',
                source: 'Building Standards Guide',
                date: '2024-02-15',
                authority: 'official',
                synthetic: true,
                url: null
            }
        ];
    }

    /**
     * Add a single document to corpus (for dynamic corpus updates)
     * @param {object} document - Document to add
     */
    addDocument(document) {
        // Validate document
        const required = ['id', 'title', 'content', 'source', 'date'];
        for (const field of required) {
            if (!(field in document)) {
                throw new Error(`Missing required field: ${field}`);
            }
        }

        // Set defaults
        if (!('authority' in document)) document.authority = 'user';
        if (!('synthetic' in document)) document.synthetic = false;

        return document;
    }

    /**
     * Filter corpus by source
     * @param {array} corpus - Corpus to filter
     * @param {string} source - Source to filter by
     * @returns {array} Filtered corpus
     */
    filterBySource(corpus, source) {
        return corpus.filter(doc => doc.source === source);
    }

    /**
     * Filter corpus by date range
     * @param {array} corpus - Corpus to filter
     * @param {string} startDate - Start date (YYYY-MM-DD)
     * @param {string} endDate - End date (YYYY-MM-DD)
     * @returns {array} Filtered corpus
     */
    filterByDateRange(corpus, startDate, endDate) {
        const start = new Date(startDate);
        const end = new Date(endDate);
        return corpus.filter(doc => {
            const docDate = new Date(doc.date);
            return docDate >= start && docDate <= end;
        });
    }

    /**
     * Get unique sources in corpus
     * @param {array} corpus - Corpus to analyze
     * @returns {array} Unique sources
     */
    getSources(corpus) {
        return [...new Set(corpus.map(doc => doc.source))];
    }

    /**
     * Get corpus statistics
     * @param {array} corpus - Corpus to analyze
     * @returns {object} Statistics
     */
    getStats(corpus) {
        return {
            totalDocuments: corpus.length,
            totalCharacters: corpus.reduce((sum, doc) => sum + doc.content.length, 0),
            sources: this.getSources(corpus),
            syntheticCount: corpus.filter(doc => doc.synthetic).length,
            realCount: corpus.filter(doc => !doc.synthetic).length,
            dateRange: {
                oldest: Math.min(...corpus.map(d => new Date(d.date).getTime())),
                newest: Math.max(...corpus.map(d => new Date(d.date).getTime()))
            }
        };
    }
}
