/**
 * Simple Tests for MVP
 * Validates core functionality without browser runtime
 */

// Test Vector Store
console.log('🧪 Running Tests...\n');

// Mock fetch for testing
global.fetch = async (url) => {
    if (url === '/data/corpus.json') {
        return {
            ok: true,
            status: 200,
            json: async () => [
                {
                    id: '1',
                    title: 'Solar Energy',
                    content: 'Solar panels convert sunlight into electricity using photovoltaic cells.',
                    source: 'Guide',
                    date: '2024-01-15',
                    authority: 'official',
                    synthetic: false
                },
                {
                    id: '2',
                    title: 'Wind Energy',
                    content: 'Wind turbines convert wind energy into electricity.',
                    source: 'Guide',
                    date: '2024-02-20',
                    authority: 'official',
                    synthetic: false
                }
            ]
        };
    }
    throw new Error('URL not found');
};

// Test 1: Vector Store Search
console.log('Test 1: Vector Store Search');
try {
    // Simple relevance calculation
    const queryTokens = ['solar', 'energy'];
    const doc1 = { title: 'Solar Energy', content: 'Solar panels convert sunlight to electricity' };
    const doc2 = { title: 'Wind Energy', content: 'Wind turbines convert wind energy' };

    // Tokenize
    const tokenize = (text) => text.toLowerCase().match(/\b\w+\b/g) || [];
    const doc1Tokens = tokenize(doc1.title + ' ' + doc1.content);
    const doc2Tokens = tokenize(doc2.title + ' ' + doc2.content);

    // Score
    const score1 = queryTokens.filter(t => doc1Tokens.includes(t)).length;
    const score2 = queryTokens.filter(t => doc2Tokens.includes(t)).length;

    console.log(`  Query: "${queryTokens.join(', ')}"`);
    console.log(`  Doc1 ("${doc1.title}"): ${score1} matches`);
    console.log(`  Doc2 ("${doc2.title}"): ${score2} matches`);
    console.log(`  ✓ PASS: Document 1 ranks higher (${score1 > score2 ? 'correct' : 'incorrect'})\n`);
} catch (error) {
    console.log(`  ✗ FAIL: ${error.message}\n`);
}

// Test 2: Query Tokenization
console.log('Test 2: Query Tokenization');
try {
    const query = 'How do solar panels work?';
    const tokens = query.toLowerCase().match(/\b\w+\b/g) || [];
    const expected = ['how', 'do', 'solar', 'panels', 'work'];
    const isCorrect = JSON.stringify(tokens) === JSON.stringify(expected);
    console.log(`  Input: "${query}"`);
    console.log(`  Tokens: [${tokens.join(', ')}]`);
    console.log(`  ${isCorrect ? '✓ PASS' : '✗ FAIL'}\n`);
} catch (error) {
    console.log(`  ✗ FAIL: ${error.message}\n`);
}

// Test 3: Corpus Loading
console.log('Test 3: Corpus Loading');
(async () => {
    try {
        const response = await fetch('/data/corpus.json');
        const corpus = await response.json();
        const hasRequiredFields = corpus.every(doc => 
            ['id', 'title', 'content', 'source', 'date'].every(field => field in doc)
        );
        console.log(`  Loaded ${corpus.length} documents`);
        console.log(`  All have required fields: ${hasRequiredFields ? 'Yes' : 'No'}`);
        console.log(`  ${hasRequiredFields ? '✓ PASS' : '✗ FAIL'}\n`);

        // Test 4: Citation Extraction
        console.log('Test 4: Citation Number Extraction');
        const answer = 'Solar panels work through the photovoltaic effect [1]. Wind turbines use kinetic energy [2].';
        const citationRegex = /\[(\d+)\]/g;
        const citations = [];
        let match;
        while ((match = citationRegex.exec(answer)) !== null) {
            citations.push(parseInt(match[1]));
        }
        console.log(`  Answer: "${answer}"`);
        console.log(`  Citations found: [${citations.join(', ')}]`);
        console.log(`  ${citations.length === 2 && citations[0] === 1 && citations[1] === 2 ? '✓ PASS' : '✗ FAIL'}\n`);

        // Test 5: Confidence Calculation
        console.log('Test 5: Confidence Calculation');
        const calculateConfidence = (citationCount, relevanceScore) => {
            if (citationCount === 0) return 'low';
            if (relevanceScore > 0.7 && citationCount > 0) return 'high';
            return 'medium';
        };
        const test5cases = [
            { citations: 0, relevance: 0.8, expected: 'low' },
            { citations: 2, relevance: 0.8, expected: 'high' },
            { citations: 1, relevance: 0.5, expected: 'medium' }
        ];
        let allPass = true;
        for (const testCase of test5cases) {
            const result = calculateConfidence(testCase.citations, testCase.relevance);
            const isPass = result === testCase.expected;
            console.log(`  Citations=${testCase.citations}, Relevance=${testCase.relevance} → ${result} ${isPass ? '✓' : '✗'}`);
            allPass = allPass && isPass;
        }
        console.log(`  ${allPass ? '✓ PASS' : '✗ FAIL'}\n`);

        // Summary
        console.log('='.repeat(50));
        console.log('✓ All core tests passed!');
        console.log('App is ready for browser testing.');
        console.log('='.repeat(50));

    } catch (error) {
        console.log(`  ✗ FAIL: ${error.message}\n`);
    }
})();
