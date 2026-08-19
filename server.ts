import express from "express";
import path from "path";
import "dotenv/config";
import { GoogleGenAI, Type, Schema, ThinkingLevel } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY || "AIzaSyADrbcxzFZpGwxJDZ5tWMPsucwR_YQcodY";
const ai = new GoogleGenAI({ apiKey });
export const app = express();

app.use(express.json({ limit: '25mb' }));

const summarySchema: Schema = {
  type: Type.OBJECT,
  properties: {
    overview: { 
      type: Type.STRING,
      description: "A concise overview of the notes (1-3 sentences depending on length)."
    },
    keyPoints: { 
      type: Type.ARRAY, 
      items: { type: Type.STRING },
      description: "A list of the most substantive key points extracted."
    },
    concepts: { 
      type: Type.ARRAY, 
      items: { type: Type.STRING },
      description: "A list of 3-6 important concepts or capitalized multi-word phrases."
    },
    actionItems: { 
      type: Type.ARRAY, 
      items: { type: Type.STRING },
      description: "Action items, commands, or 'must do' tasks identified in the text. Empty array if none."
    }
  },
  required: ["overview", "keyPoints", "concepts", "actionItems"]
};

const quizSchema: Schema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING, description: "A unique identifier for the question (e.g., 'q-1')" },
      question: { type: Type.STRING, description: "The multiple choice question based on the text." },
      options: { type: Type.ARRAY, items: { type: Type.STRING }, description: "An array of exactly 4 options." },
      correctAnswer: { type: Type.STRING, description: "The exact string of the correct answer from the options array." }
    },
    required: ["id", "question", "options", "correctAnswer"]
  }
};

const CANDIDATE_MODELS = [
  "gemini-3.7-flash",
  "gemini-flash-latest",
  "gemini-3.1-flash-lite"
];

async function generateWithRetry(baseConfig: any) {
  let lastError: any = null;

  for (const model of CANDIDATE_MODELS) {
    try {
      const response = await ai.models.generateContent({
        ...baseConfig,
        model,
      });
      return response;
    } catch (err: any) {
      lastError = err;
      const errMsg = err?.message || "";
      const isQuota = err?.status === 429 || errMsg.includes("429") || errMsg.includes("RESOURCE_EXHAUSTED") || errMsg.includes("Quota exceeded");
      const isOverloaded = err?.status === 503 || errMsg.includes("503") || errMsg.includes("overloaded") || errMsg.includes("high demand");

      console.warn(`Model ${model} request failed: ${errMsg}`);

      if (isOverloaded) {
        // Retry once after brief pause for transient overloaded server
        try {
          await new Promise((r) => setTimeout(r, 1000));
          return await ai.models.generateContent({ ...baseConfig, model });
        } catch (retryErr: any) {
          lastError = retryErr;
        }
      }
      // On quota exhaustion or persistent failure, seamlessly continue to next candidate model
    }
  }

  throw lastError || new Error("Failed to generate AI content with available models.");
}

  const router = express.Router();

  // API endpoint for OCR / Image-based PDF page text extraction
  router.post("/extract-text", async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body;
      if (!imageBase64) {
        return res.status(400).json({ error: "Image data is required" });
      }

      const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+]+;base64,/, "");

      const response = await generateWithRetry({
        contents: [
          {
            role: "user",
            parts: [
              {
                inlineData: {
                  data: cleanBase64,
                  mimeType: mimeType || "image/jpeg"
                }
              },
              {
                text: "Transcribe all legible text from this scanned document page accurately. Preserve formatting and headers. Output ONLY extracted text."
              }
            ]
          }
        ],
        config: {
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW
          }
        }
      });

      const extractedText = response?.text || "";
      res.json({ text: extractedText.trim() });
    } catch (err: any) {
      console.error("OCR Extraction Error:", err);
      const errMsg = err?.message || "";
      if (errMsg.includes("Quota exceeded") || errMsg.includes("RESOURCE_EXHAUSTED") || err?.status === 429) {
        return res.status(429).json({ error: "Gemini API free tier rate limit reached. Please wait ~30-60 seconds before retrying." });
      }
      res.status(500).json({ error: "Failed to extract text from document image" });
    }
  });

  // API endpoints
  router.post("/summarize", async (req, res) => {
    try {
      const { text, length } = req.body;
      if (!text || typeof text !== "string" || text.trim().length === 0) {
        return res.status(400).json({ error: "Text is required" });
      }

      let lengthInstructions = "Create a balanced summary with 2 sentences of overview and 4 key points.";
      if (length === "Concise") {
        lengthInstructions = "Create a very concise summary with 1 sentence overview and exactly 2 key points.";
      } else if (length === "Detailed") {
        lengthInstructions = "Create a highly detailed summary with 3 sentences of overview and 6 key points.";
      }

      const prompt = `You are an expert study and research assistant.
CRITICAL INSTRUCTION: You MUST strictly and exclusively summarize the full provided text below.
Do NOT use default or unrelated topics. Base all overview sentences, key points, concepts, and action items entirely on the provided input text.

${lengthInstructions}

================ USER PROVIDED CONTENT START ================
${text}
================ USER PROVIDED CONTENT END ================`;

      const response = await generateWithRetry({
        contents: [
          { role: "user", parts: [{ text: prompt }] }
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: summarySchema,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW
          }
        }
      });

      const responseText = response?.text;
      if (!responseText) throw new Error("No response from Gemini");
      
      const data = JSON.parse(responseText);
      res.json(data);
    } catch (err: any) {
      console.error("Summarize Error:", err);
      const errMsg = err?.message || "";
      if (errMsg.includes("Quota exceeded") || errMsg.includes("RESOURCE_EXHAUSTED") || err?.status === 429) {
        return res.status(429).json({ error: "Gemini API free tier rate limit reached. Please wait ~30-60 seconds before retrying." });
      }
      res.status(500).json({ error: err.message || "Failed to generate summary" });
    }
  });

  router.post("/quiz", async (req, res) => {
    try {
      const { text } = req.body;
      if (!text || typeof text !== "string" || text.trim().length === 0) {
        return res.status(400).json({ error: "Text is required" });
      }

      const prompt = `Create a 4-question multiple choice quiz strictly based on the following provided content. Make sure questions test real facts and concepts from the text, and all 4 options per question are distinct and realistic.

================ USER PROVIDED CONTENT START ================
${text}
================ USER PROVIDED CONTENT END ================`;

      const response = await generateWithRetry({
        contents: [
          { role: "user", parts: [{ text: prompt }] }
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: quizSchema,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW
          }
        }
      });

      const responseText = response?.text;
      if (!responseText) throw new Error("No response from Gemini");
      
      const data = JSON.parse(responseText);
      res.json(data);
    } catch (err: any) {
      console.error("Quiz Error:", err);
      const errMsg = err?.message || "";
      if (errMsg.includes("Quota exceeded") || errMsg.includes("RESOURCE_EXHAUSTED") || err?.status === 429) {
        return res.status(429).json({ error: "Gemini API free tier rate limit reached. Please wait ~30-60 seconds before retrying." });
      }
      res.status(500).json({ error: err.message || "Failed to generate quiz" });
    }
  });

  app.use("/api", router);
  app.use("/.netlify/functions/api", router);

if (process.env.NETLIFY !== "true") {
  async function startServer() {
    const PORT = 3000;
    // Vite middleware for development
    if (process.env.NODE_ENV !== "production") {
      const { createServer: createViteServer } = await import("vite");
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: "spa",
      });
      app.use(vite.middlewares);
    } else {
      const distPath = path.join(process.cwd(), 'dist');
      app.use(express.static(distPath));
      app.get('*', (req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }

    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on http://0.0.0.0:${PORT}`);
    });
  }

  startServer();
}
