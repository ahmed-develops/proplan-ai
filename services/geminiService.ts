import { GoogleGenAI, Type } from "@google/genai";
import { TaskCategory } from "../types";

// Helper to get enum values as string array for prompt
const categories = Object.values(TaskCategory).join(', ');

export const generateProjectPlan = async (description: string): Promise<any[]> => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("API Key not found in environment variables");
  }

  const ai = new GoogleGenAI({ apiKey });

  const systemInstruction = `
    You are an expert Project Manager. 
    Your goal is to break down a high-level project description into a concrete list of tasks.
    
    Rules:
    1. Break the project into 10-20 logical tasks.
    2. Assign a duration (in days) to each task.
    3. Assign a valid category from: ${categories}.
    4. Determine dependencies (as indices of previous tasks).
    5. The tasks should be granular leaf tasks. Do not create summary tasks, the system will group them.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Create a project plan for: ${description}`,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING, description: "Actionable task name" },
              category: { type: Type.STRING, description: "One of the valid categories" },
              duration: { type: Type.INTEGER, description: "Duration in days" },
              dependencyIndices: { 
                type: Type.ARRAY, 
                items: { type: Type.INTEGER },
                description: "Array of indices of tasks this task depends on" 
              },
            },
            required: ["name", "category", "duration", "dependencyIndices"]
          }
        }
      }
    });

    const text = response.text;
    if (!text) return [];
    
    return JSON.parse(text);
  } catch (error) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};
