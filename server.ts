import express from "express";
import path from "path";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Unified AI API Caller (Gemini primary, OpenRouter fallback)
async function callAI(
  systemInstruction: string,
  modelInput: string,
  temperature: number,
  responseSchema: any
): Promise<any> {
  const geminiApiKey = process.env.GEMINI_API_KEY;
  const openRouterApiKey = process.env.OPENROUTER_API_KEY;

  if (!geminiApiKey && !openRouterApiKey) {
    throw new Error("Neither GEMINI_API_KEY nor OPENROUTER_API_KEY is configured.");
  }

  let lastError: any = null;

  // Try Gemini Native First
  if (geminiApiKey) {
    try {
      const ai = new GoogleGenAI({
        apiKey: geminiApiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: modelInput,
        config: {
          systemInstruction,
          temperature,
          responseMimeType: "application/json",
          responseSchema,
        },
      });
      const responseText = response.text;
      if (!responseText) throw new Error("No response text returned from the AI engine.");
      return JSON.parse(responseText.trim());
    } catch (err: any) {
      console.warn("Gemini API failed or error occurred. Attempting OpenRouter fallback...", err.message);
      lastError = err;
      if (!openRouterApiKey) throw new Error("Gemini API is exhausted and no OpenRouter key is available.");
    }
  }

  // OpenRouter Fallback
  if (openRouterApiKey) {
    try {
      const schemaString = JSON.stringify(responseSchema, null, 2);
      const systemPromptWithSchema = `${systemInstruction}\n\nIMPORTANT: You must return ONLY a valid JSON object strictly adhering to this schema. Do not wrap in markdown quotes:\n${schemaString}`;

      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${openRouterApiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": process.env.APP_URL || "http://localhost:3000",
          "X-Title": "AI Code Fixer"
        },
        body: JSON.stringify({
          model: "google/gemma-4-31b-it:free",
          messages: [
            { role: "system", content: systemPromptWithSchema },
            { role: "user", content: modelInput }
          ],
          temperature: temperature,
          response_format: { type: "json_object" }
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`OpenRouter API Error: ${response.status} ${errorText}`);
      }

      const data = await response.json();
      let content = data.choices?.[0]?.message?.content;
      if (!content) throw new Error("No response content returned from OpenRouter.");

      content = content.replace(/^```json/i, "").replace(/```$/i, "").trim();
      return JSON.parse(content);
    } catch (err) {
      console.error("OpenRouter API also failed:", err);
      throw new Error("Both Gemini and OpenRouter free quotas are exhausted right now. Please wait 15 seconds and try again.");
    }
  }
}

// REST API endpoint for Code Analysis and Optimization
app.post("/api/analyze", async (req, res) => {
  try {
    const { code, language = "Python", mode = "STRICT", customPrompt = "" } = req.body;

    if (!code || typeof code !== "string" || code.trim() === "") {
      return res.status(400).json({ error: "No code input provided for analysis." });
    }

    // Construct precise instruction prompt based on language and analysis mode
    const systemInstruction = 
      `You are AI Code Fixer, an intelligent workbench and senior software engineer. ` +
      `Your task is to analyze, troubleshoot, repair, and optimize the provided ${language} source code. ` +
      `Focus on: ` +
      `1. Vulnerability patch (resolving any potential security loops, direct eval() usages, SQL injections, etc.). ` +
      `2. Logic correction (fixing runtime bugs or faulty recursions). ` +
      `3. Performance alignment (iterative over extreme recursive, caching if possible). ` +
      `4. Readability and type-safety (adding type hints, clean documentation). ` +
      `Strictly adhere to the selected analysis mode: "${mode}". ` +
      `Always return a structured JSON response conforming to the exact schema supplied.`;

    const modelInput = `
Here is the developer's source code to optimize:
\`\`\`${language.toLowerCase()}
${code}
\`\`\`

Selected Language: ${language}
Workbench Settings: Mode="${mode}"

${customPrompt ? `Additional Instructions: ${customPrompt}` : ""}
`;

    // Fetch structured content from AI Engine
    const temperature = mode === "CREATIVE" ? 0.7 : 0.2;
    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        fixedCode: {
          type: Type.STRING,
          description: "The complete revised, corrected, and optimized source code.",
        },
        summary: {
          type: Type.ARRAY,
          items: {
            type: Type.STRING,
            description: "Critical bullet points of optimizations made (e.g. 'Added type hints', 'Replaced recursive with iterative loop'). Max 3 items.",
          },
          description: "A compact summary of major changes.",
        },
        explanation: {
          type: Type.STRING,
          description: "Deep dive technical analysis of bugs fixed and improvements made, in elegant Markdown.",
        },
      },
      required: ["fixedCode", "summary", "explanation"],
    };

    const resultObj = await callAI(systemInstruction, modelInput, temperature, responseSchema);
    return res.json(resultObj);

  } catch (error: any) {
    console.error("Gemini API Error in /api/analyze:", error);
    return res.status(500).json({ 
      error: error.message || "An unexpected error occurred while analyzing the code." 
    });
  }
});

// REST API endpoint for Code Execution Sandbox / Simulator
app.post("/api/run", async (req, res) => {
  try {
    const { code, language = "Python", stdin = "" } = req.body;

    if (!code || typeof code !== "string" || code.trim() === "") {
      return res.status(400).json({ error: "No code input provided for run execution." });
    }

    const systemInstruction = 
      `You are an Advanced High-Fidelity Sandboxed Code Compiler & Runtime Environment Executor. ` +
      `Your task is to parse, compile (if compiled language), and execute the source code of any given programming language. ` +
      `You must take into consideration the stdin/input stream parameters as the standard input for variables or read requests (like input() in Python). ` +
      `Produce the identical stdout, stderr, exitCode, and high-fidelity runtime simulation. ` +
      `If there is a compilation error (such as a Rust Borrow checker error or syntax error), output the actual terminal compiler error in stderr, keep stdout empty, and output exitCode: 1. ` +
      `For SQL language, simulate tabular execution of query against realistic mock tables and select return statements inside stdout. ` +
      `Do not explain anything outside the schema. Just output the results strictly adhering to the JSON schema supplied.`;

    const modelInput = `
Run the following source code under modern sandboxed execution:
Language: ${language}

Input Streams (stdin):
"""
${stdin}
"""

Source Code:
\`\`\`${language.toLowerCase()}
${code}
\`\`\`
`;

    const temperature = 0.1; // very low temperature for precise factual code execution simulation
    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        stdout: {
          type: Type.STRING,
          description: "Standard output captured by running the code program.",
        },
        stderr: {
          type: Type.STRING,
          description: "Standard error or compilation warnings/failing messages generated during syntax scanning or evaluation.",
        },
        exitCode: {
          type: Type.INTEGER,
          description: "Standard terminal execution exit code. Typically 0 for successful runtime flow, and others (like 1) for errors.",
        },
        logs: {
          type: Type.STRING,
          description: "Diagnostic/compiler log trace or engine status information (e.g. 'Finished compilation in 152ms', 'Running program...').",
        }
      },
      required: ["stdout", "stderr", "exitCode", "logs"],
    };

    const result = await callAI(systemInstruction, modelInput, temperature, responseSchema);
    return res.json(result);

  } catch (error: any) {
    console.error("Gemini API Error in /api/run:", error);
    return res.status(500).json({ 
      error: error.message || "An unexpected error occurred while executing the code program." 
    });
  }
});

// Start routing config
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    // Development Mode
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Production Mode
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server successfully started. Running on port ${PORT}`);
  });
}

startServer();
