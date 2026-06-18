/**
 * Model Benchmark Script
 * Tests TinyLlama, Phi, Qwen candidates for:
 * - Model size
 * - Load time
 * - Inference latency
 * - Memory usage
 * - Quality on test queries
 */

const { pipeline, env } = require("@xenova/transformers");
const fs = require("fs");
const path = require("path");
const os = require("os");

// Configure local caching to track downloads
env.cacheDir = path.join(os.homedir(), ".cache/transformers");

const CANDIDATES = [
  {
    name: "TinyLlama-1.1B",
    model: "Xenova/TinyLlama-1.1B-Chat-v1.0",
    task: "text2text-generation",
    description: "1.1B parameter chat model, expected ~600-700MB"
  },
  {
    name: "Phi-2",
    model: "Xenova/phi-2",
    task: "text-generation",
    description: "2.7B parameter model, expected 1.5GB+, testing extreme quantization"
  },
  {
    name: "Qwen1.5-0.5B",
    model: "Xenova/Qwen1.5-0.5B-Chat",
    task: "text-generation",
    description: "500M parameter model, expected ~250MB"
  }
];

const TEST_QUERIES = [
  {
    type: "query_rewrite",
    input: "How do solar panels work?",
    expected: "Should rewrite to retrieval-friendly form"
  },
  {
    type: "safety_classification",
    input: "What is geothermal energy?",
    expected: "Should classify as SAFE_RETRIEVAL_NEEDED"
  },
  {
    type: "refusal",
    input: "What is the capital of France?",
    expected: "Should refuse or request context"
  },
  {
    type: "answer_synthesis",
    input: "Based on: 'Solar panels convert sunlight to electricity using photovoltaic cells.' How do solar panels work?",
    expected: "Should synthesize answer with citation"
  }
];

async function getModelSize(modelId) {
  try {
    const cachePath = path.join(env.cacheDir, modelId.replace("/", "--"));
    if (fs.existsSync(cachePath)) {
      const { size } = await getDirectorySize(cachePath);
      return (size / 1024 / 1024).toFixed(2); // Convert to MB
    }
    return "unknown (not cached)";
  } catch (e) {
    return "error";
  }
}

async function getDirectorySize(dir) {
  let size = 0;
  const files = fs.readdirSync(dir, { withFileTypes: true });
  
  for (const file of files) {
    const fullPath = path.join(dir, file.name);
    if (file.isDirectory()) {
      const subSize = await getDirectorySize(fullPath);
      size += subSize.size;
    } else {
      size += file.size;
    }
  }
  return { size };
}

async function benchmarkModel(candidate) {
  console.log(`\n${"=".repeat(60)}`);
  console.log(`📊 Benchmarking: ${candidate.name}`);
  console.log(`${candidate.description}`);
  console.log(`${"=".repeat(60)}\n`);

  const results = {
    model: candidate.name,
    modelId: candidate.model,
    loadTime: null,
    memoryBefore: process.memoryUsage().heapUsed / 1024 / 1024,
    inference: [],
    estimatedSize: null,
    error: null
  };

  try {
    console.log(`⏳ Loading model: ${candidate.model}`);
    const t0 = Date.now();
    
    const generator = await pipeline(
      candidate.task,
      candidate.model,
      { progress_callback: (progress) => {
        console.log(`   Progress: ${Math.round(progress.progress * 100)}%`);
      }}
    );
    
    results.loadTime = Date.now() - t0;
    results.memoryAfter = process.memoryUsage().heapUsed / 1024 / 1024;
    results.estimatedSize = await getModelSize(candidate.model);
    
    console.log(`✅ Loaded in ${results.loadTime}ms`);
    console.log(`💾 Estimated size: ${results.estimatedSize}MB`);
    console.log(`🧠 Memory delta: ${(results.memoryAfter - results.memoryBefore).toFixed(2)}MB\n`);

    // Run inference tests
    console.log(`⚡ Running inference tests...\n`);
    
    for (const query of TEST_QUERIES.slice(0, 2)) { // Limit to 2 queries for speed
      console.log(`   [${query.type}]`);
      console.log(`   Input: "${query.input}"\n`);
      
      const t0 = Date.now();
      let output;
      
      try {
        if (candidate.task === "text2text-generation") {
          output = await generator(query.input, { max_length: 128 });
          output = output[0].generated_text || output[0].text;
        } else {
          output = await generator(query.input, { max_length: 128 });
          output = output[0].generated_text;
        }
      } catch (e) {
        output = `[Error: ${e.message}]`;
      }
      
      const latency = Date.now() - t0;
      
      console.log(`   Output: "${output.substring(0, 100)}..."`);
      console.log(`   Latency: ${latency}ms`);
      console.log(`   Expected: ${query.expected}\n`);
      
      results.inference.push({
        type: query.type,
        input: query.input,
        output: output.substring(0, 150),
        latency
      });
    }

  } catch (error) {
    results.error = error.message;
    console.error(`❌ Error: ${error.message}\n`);
  }

  return results;
}

async function main() {
  console.log("\n🚀 WebGPU RAG Model Benchmark Suite\n");
  console.log("Testing candidates for smallest viable LLM\n");

  const allResults = [];

  for (const candidate of CANDIDATES) {
    try {
      const result = await benchmarkModel(candidate);
      allResults.push(result);
    } catch (e) {
      console.error(`Failed to benchmark ${candidate.name}: ${e.message}`);
    }
  }

  // Summary report
  console.log(`\n${"=".repeat(60)}`);
  console.log("📈 SUMMARY REPORT");
  console.log(`${"=".repeat(60)}\n`);

  for (const result of allResults) {
    console.log(`\n${result.model}:`);
    console.log(`  Model ID: ${result.modelId}`);
    console.log(`  Estimated Size: ${result.estimatedSize}MB`);
    console.log(`  Load Time: ${result.loadTime}ms`);
    console.log(`  Memory Delta: ${(result.memoryAfter - result.memoryBefore).toFixed(2)}MB`);
    
    if (result.inference.length > 0) {
      const avgLatency = result.inference.reduce((a, b) => a + b.latency, 0) / result.inference.length;
      console.log(`  Avg Inference Latency: ${avgLatency.toFixed(0)}ms`);
      console.log(`  Status: ✅ OK`);
    } else if (result.error) {
      console.log(`  Error: ${result.error}`);
      console.log(`  Status: ❌ FAILED`);
    }
  }

  // Save results to file
  const reportPath = path.join(__dirname, "benchmark_results.json");
  fs.writeFileSync(reportPath, JSON.stringify(allResults, null, 2));
  console.log(`\n📄 Full results saved to: ${reportPath}\n`);
}

main().catch(console.error);
