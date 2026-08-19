import express from "express";
import path from "path";
import { GoogleGenAI, Type, Schema } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
export const app = express();

app.use(express.json({ limit: '5mb' }));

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

async function generateWithRetry(config: any, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await ai.models.generateContent(config);
    } catch (err: any) {
      if (err.status === 503 || err.message?.includes("503") || err.message?.includes("experiencing high demand")) {
        if (i === maxRetries - 1) throw err;
        const delay = Math.pow(2, i) * 1000 + Math.random() * 1000;
        console.log(`Model is overloaded, retrying in ${Math.round(delay)}ms... (Attempt ${i + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, delay));
      } else {
        throw err;
      }
    }
  }
}

  const router = express.Router();

  // API endpoints
  router.post("/summarize", async (req, res) => {
    try {
      const { text, length } = req.body;
      if (!text) {
        return res.status(400).json({ error: "Text is required" });
      }

      let lengthInstructions = "Create a balanced summary with 2 sentences of overview and 4 key points.";
      if (length === "Concise") {
        lengthInstructions = "Create a very concise summary with 1 sentence overview and exactly 2 key points.";
      } else if (length === "Detailed") {
        lengthInstructions = "Create a highly detailed summary with 3 sentences of overview and 6 key points.";
      }

      const response = await generateWithRetry({
        model: "gemini-3.6-flash",
        contents: [
          { role: "user", parts: [{ text: `Summarize the following notes. ${lengthInstructions}\n\nNotes:\n${text}` }] }
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: summarySchema,
        }
      });

      const responseText = response?.text;
      if (!responseText) throw new Error("No response from Gemini");
      
      const data = JSON.parse(responseText);
      res.json(data);
    } catch (err: any) {
      console.error("Summarize Error:", err);
      res.status(500).json({ error: "Failed to generate summary" });
    }
  });

  router.post("/quiz", async (req, res) => {
    try {
      const { text } = req.body;
      if (!text) {
        return res.status(400).json({ error: "Text is required" });
      }

      const response = await generateWithRetry({
        model: "gemini-3.6-flash",
        contents: [
          { role: "user", parts: [{ text: `Create a 4-question multiple choice quiz based on the following notes. Make sure questions are challenging and options are distinct. Always return exactly 4 options per question.\n\nNotes:\n${text}` }] }
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: quizSchema,
        }
      });

      const responseText = response?.text;
      if (!responseText) throw new Error("No response from Gemini");
      
      const data = JSON.parse(responseText);
      res.json(data);
    } catch (err: any) {
      console.error("Quiz Error:", err);
      res.status(500).json({ error: "Failed to generate quiz" });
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
